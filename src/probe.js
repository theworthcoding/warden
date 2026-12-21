// The three probe types (specs/mcp-server.md section 8.4). Free of side effects; no credentials sent.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { Refusal, isSecretPath } from './gate.js';
import { hostOf, IDENTITY_FACTS } from './constitution.js';

const MAX_REQUESTS = 60;
const TIMEOUT_MS = 10_000;
const refuse = (m) => {
  throw new Refusal(m);
};

export function allowedHosts(con) {
  return new Set(['localhost', '127.0.0.1', ...(con?.hosts ?? [])]);
}

// ---------- http ----------

// Resolve the base address: `local`, `production`, or a URL whose host is allowed.
export function httpBase(probe, con, choice) {
  const facts = probe.base;
  let fact;
  if (!choice) fact = facts.includes('local_url') ? 'local_url' : facts[0];
  else if (choice === 'local' || choice === 'production') fact = `${choice}_url`;
  if (fact) {
    if (!facts.includes(fact)) refuse(`This rule's probe targets ${facts.join(' or ')}, not ${fact}.`);
    const v = con?.facts[fact];
    if (!v) refuse(`warden.md has no "${fact === 'local_url' ? 'Local URL' : 'Production URL'}" identity row; the probe needs it. Add the row (skill warden-stage).`);
    return new URL(/^[a-z]+:\/\//i.test(v) ? v : `https://${v}`);
  }
  let u;
  try {
    u = new URL(choice);
  } catch {
    refuse(`base must be "local", "production" or a URL; got "${choice}".`);
  }
  if (!allowedHosts(con).has(u.hostname.toLowerCase()))
    refuse(`The host ${u.hostname} is not allowed. Probes reach only localhost, 127.0.0.1 and the hosts of the constitution's Production URL and Local URL. No connection was opened.`);
  return u;
}

async function fetchOnce(url, budget) {
  if (budget.n++ >= MAX_REQUESTS) throw new Error(`more than ${MAX_REQUESTS} requests in one call`);
  return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'user-agent': 'warden-probe' } });
}

// One request; follows a redirect only within the same origin. Cross-origin redirects are reported, not followed.
async function request(url, allowed, budget, notes) {
  let cur = url;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetchOnce(cur, budget);
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = new URL(loc, cur);
      if (next.origin === cur.origin) {
        notes.push(`redirect ${res.status} to ${next.pathname} (same origin, followed)`);
        cur = next;
        continue;
      }
      notes.push(`redirect ${res.status} to ${next.origin}${next.pathname} reported, not followed${allowed.has(next.hostname) ? '' : ' (host outside the allowed set)'}`);
    }
    return { res, body: await res.text(), url: cur };
  }
  throw new Error('too many same-origin redirects');
}

function matchOne(m, r, ctx) {
  const fails = [];
  const h = r.res.headers;
  if (m.status != null && ![m.status].flat().includes(r.res.status)) fails.push(`status ${r.res.status}, expected ${[m.status].flat().join(' or ')}`);
  for (const name of m.headers ?? []) if (!h.has(name)) fails.push(`header ${name} missing`);
  for (const [name, re] of Object.entries(m.header_match ?? {})) if (!new RegExp(re, 'i').test(h.get(name) ?? '')) fails.push(`header ${name} does not match /${re}/`);
  for (const re of m.body_match ?? []) if (!new RegExp(re, 'im').test(r.body)) fails.push(`body does not match /${re}/`);
  for (const s of m.body_lacks ?? []) if (r.body.toLowerCase().includes(s.toLowerCase())) fails.push(`body contains "${s}"`);
  for (const p of m.links_to ?? []) if (!new RegExp(`href=["'](?:[a-z]+://[^"'/]+)?${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?["'?#]`, 'i').test(r.body)) fails.push(`no link to ${p}`);
  if (m.body_contains_base && !r.body.includes(ctx.base.origin)) fails.push(`body does not contain ${ctx.base.origin}`);
  if (m.body_contains_picks) {
    for (const p of Object.values(ctx.con?.picks ?? {}))
      if (p.option?.flags?.[m.body_contains_picks] && !r.body.toLowerCase().includes(p.pick.toLowerCase())) fails.push(`body does not name the pick "${p.pick}"`);
  }
  if (m.any_of && !m.any_of.some((sub) => matchOne(sub, r, ctx).length === 0)) fails.push(`none of ${m.any_of.length} alternatives matched`);
  return fails;
}

export async function runHttp(probe, con, choice) {
  const base = httpBase(probe, con, choice);
  const allowed = allowedHosts(con);
  const budget = { n: 0 };
  const lines = [];
  let pass = true;
  const ctx = { base, con };
  for (const req of probe.requests) {
    let path = req.path;
    if (path?.fact) {
      const key = path.fact;
      path = con?.facts[key];
      if (!path) refuse(`warden.md has no "${IDENTITY_FACTS[key] ?? key}" identity row; the probe needs it.`);
    } else if (path?.missing) path = `/warden-probe-missing-${randomBytes(6).toString('hex')}`;
    const target = new URL(base);
    if (req.scheme) target.protocol = `${req.scheme}:`;
    const notes = [];
    try {
      if (path?.linked_asset) {
        const home = await request(new URL('/', target), allowed, budget, notes);
        const m = /<link[^>]+rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["']|<script[^>]+src=["']([^"']+)["']/i.exec(home.body);
        if (!m) {
          pass = false;
          lines.push(`GET ${target.origin}/ : no linked stylesheet or script found`);
          continue;
        }
        const asset = new URL(m[1] ?? m[2], home.url);
        if (!allowed.has(asset.hostname)) {
          pass = false;
          lines.push(`linked asset ${asset.origin}${asset.pathname} is on a host outside the allowed set; not fetched`);
          continue;
        }
        path = asset.pathname + asset.search;
        Object.assign(target, { host: asset.host, protocol: asset.protocol });
      }
      const url = new URL(path, target);
      const r = await request(url, allowed, budget, notes);
      const fails = matchOne(req.match, r, ctx);
      const shown = ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'strict-transport-security', 'location', 'x-request-id', 'request-id', 'x-correlation-id', 'cf-cache-status', 'x-cache'].filter((x) => r.res.headers.has(x)).map((x) => `${x}: ${r.res.headers.get(x).slice(0, 200)}`);
      lines.push(`GET ${url.href} -> ${r.res.status}${fails.length ? ' FAIL: ' + fails.join('; ') : ' pass'}`, ...notes, ...shown);
      if (fails.length) pass = false;
    } catch (e) {
      pass = false;
      lines.push(`GET ${new URL(typeof path === 'string' ? path : '/', target).href} -> could not connect: ${e.cause?.code ?? e.name}: ${e.cause?.message ?? e.message}`, ...notes);
    }
  }
  return { pass, request: `http probe of ${base.origin}`, lines };
}

// ---------- dns ----------

export function dnsDomain(probe, con, name) {
  const prod = hostOf(con?.facts.production_url);
  if (!prod) refuse('warden.md has no "Production URL" identity row; the DNS probe needs the production domain.');
  if (!name) refuse(`This DNS probe needs the sending domain as input ("name"): the production domain ${prod}, a subdomain of it, or its parent domain.`);
  const n = name.toLowerCase().replace(/\.$/, '');
  const ok = n === prod || n.endsWith(`.${prod}`) || (prod.endsWith(`.${n}`) && n.includes('.'));
  if (!ok) refuse(`The name ${n} is not the production domain ${prod}, a subdomain of it, or its parent. No lookup was made.`);
  return n;
}

export async function runDns(probe, con, name, supplied = {}, resolver = new Resolver()) {
  const domain = dnsDomain(probe, con, name);
  const pickDns = con?.picks?.email?.option?.dns ?? {};
  const value = (k) => supplied[k] ?? pickDns[k];
  const fill = (t) => t.replaceAll('{domain}', domain);
  const lines = [];
  let pass = true;
  const txt = async (n) => (await resolver.resolveTxt(n)).map((r) => r.join(''));
  for (const lk of probe.lookups) {
    let names;
    if (typeof lk.name === 'string') names = [fill(lk.name)];
    else {
      const v = value(lk.name.pick_dns);
      if (v == null) refuse(`The email pick does not list "${lk.name.pick_dns}". Pass it in "values" (for example the names the vendor dashboard shows).`);
      names = [v].flat().map(fill);
    }
    for (const n of names) {
      if (!(n === domain || n.endsWith(`.${domain}`))) refuse(`The lookup name ${n} is outside the sending domain ${domain}.`);
      let records = [];
      let looked = n;
      try {
        records = await txt(n);
      } catch {}
      if (!records.length && lk.record === 'TXT_OR_CNAME') {
        try {
          records = (await resolver.resolveCname(n)).map((c) => `CNAME ${c}`);
        } catch {}
      }
      if (!records.length && lk.parent_fallback) {
        const [label, ...rest] = n.split('.');
        const parentDomain = rest.slice(1).join('.');
        if (parentDomain.includes('.')) {
          looked = `${label}.${parentDomain}`;
          try {
            records = await txt(looked);
          } catch {}
        }
      }
      let ok;
      const m = lk.match;
      if (m.exists) ok = records.length > 0;
      else if (m.contains_pick_dns) {
        const want = value(m.contains_pick_dns);
        if (want == null) refuse(`The email pick does not list "${m.contains_pick_dns}". Pass it in "values".`);
        ok = records.some((r) => r.includes(want));
      } else if (m.regex) ok = records.some((r) => new RegExp(m.regex, 'i').test(r));
      lines.push(`${lk.record} ${looked}: ${records.length ? records.map((r) => r.slice(0, 200)).join(' | ') : 'no record'} -> ${ok ? 'pass' : 'FAIL'}`);
      if (!ok) pass = false;
    }
  }
  return { pass, request: `dns probe of ${domain}`, lines };
}

// ---------- file ----------

function inside(root, p) {
  const abs = resolve(root, p);
  const rel = relative(root, abs);
  if (rel.startsWith('..') || isAbsolute(rel)) refuse(`The path ${p} is outside the repository.`);
  return abs;
}

function glob(root, pattern) {
  const dir = inside(root, dirname(pattern));
  const re = new RegExp(`^${basename(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  try {
    return readdirSync(dir).filter((f) => re.test(f)).map((f) => relative(root, join(dir, f)));
  } catch {
    return [];
  }
}

// Refuse a probe definition that would read a secrets file (checked before anything runs).
export function checkFileProbe(probe, extraSecrets) {
  for (const c of probe.checks)
    if (c.check === 'contains') for (const p of c.path_any ?? [c.path_glob]) if (isSecretPath(p, extraSecrets)) refuse(`The path ${p} is on the secrets list; a "contains" check on it is refused. "exists" and "is git-ignored" checks are allowed.`);
}

export function runFile(probe, root, extraSecrets = []) {
  checkFileProbe(probe, extraSecrets);
  const lines = [];
  let pass = true;
  for (const c of probe.checks) {
    const candidates = c.path_any ?? glob(root, c.path_glob);
    for (const p of candidates) inside(root, p);
    let ok;
    let note;
    if (c.check === 'ignored') {
      const p = candidates[0];
      ok = spawnSync('git', ['check-ignore', '-q', p], { cwd: root }).status === 0;
      note = `${p} is ${ok ? '' : 'not '}git-ignored`;
    } else {
      let found = candidates.filter((p) => existsSync(join(root, p)));
      if (c.newer_than_days) found = found.filter((p) => Date.now() - statSync(join(root, p)).mtimeMs < c.newer_than_days * 86_400_000);
      const p = found[0];
      if (c.check === 'exists') {
        ok = Boolean(p);
        note = p ? `${p} exists` : `none of ${candidates.join(', ') || c.path_glob} exists${c.newer_than_days ? ` newer than ${c.newer_than_days} days` : ''}`;
      } else {
        if (p && isSecretPath(p, extraSecrets)) refuse(`The path ${p} is on the secrets list; a "contains" check on it is refused.`);
        const body = p ? readFileSync(join(root, p), 'utf8') : '';
        const missing = (c.patterns ?? []).filter((re) => !new RegExp(re, 'im').test(body));
        ok = Boolean(p) && missing.length === 0;
        note = !p ? `none of ${candidates.join(', ')} exists` : missing.length ? `${p} lacks ${missing.map((m) => `/${m}/`).join(', ')}` : `${p} contains every pattern`;
      }
    }
    lines.push(`${c.check}: ${note} -> ${ok ? 'pass' : 'FAIL'}`);
    if (!ok) pass = false;
  }
  return { pass, request: 'file probe', lines };
}
