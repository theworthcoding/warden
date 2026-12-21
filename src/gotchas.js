// Gotchas sheets (specs/gotchas.md sections 2, 3 and 7): parse, merge, index, and match signals.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_ROOT } from './catalog.js';
import { credentialClass } from './gate.js';

export const KEY_RE = /^[a-z0-9-]+$/;
// The shipped folder; WARDEN_GOTCHAS_DIR exists only so tests can use fixture sheets.
export const shippedDir = () => process.env.WARDEN_GOTCHAS_DIR ?? join(PKG_ROOT, 'gotchas');
export const projectDir = (root) => join(root, '.warden', 'gotchas');

const HEADER = { vendor: 'vendor', key: 'key', packages: 'packages', names: 'names', hosts: 'hosts', env: 'env', tools: 'tools', files: 'files' };
const FIELDS = { 'what it looks like': 'looks_like', 'why it happens': 'why', 'rule to follow': 'rule', 'how to check': 'check', source: 'source', 'not confirmed': 'unconfirmed', date: 'date', rules: 'rules', drop: 'drop', reason: 'reason' };
export const SIGNAL_KINDS = ['packages', 'names', 'hosts', 'env', 'tools', 'files'];

const strip = (v) => v.replace(/`/g, '').trim();
const list = (v) => v.split(',').map(strip).filter(Boolean);

function tableRows(lines) {
  const out = [];
  for (const l of lines) {
    if (!/^\s*\|/.test(l) || /^[\s|:-]+$/.test(l)) continue;
    const c = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => x.replace(/\\\|/g, '|').trim());
    if (c.length >= 2) out.push([c[0].toLowerCase(), c.slice(1).join('|').trim()]);
  }
  return out;
}

function parseHeader(lines) {
  const h = { vendor: null, key: null, signals: Object.fromEntries(SIGNAL_KINDS.map((k) => [k, []])) };
  const title = lines.find((l) => /^#\s+/.test(l));
  for (const [label, value] of tableRows(lines)) {
    const f = HEADER[label];
    if (!f) continue;
    if (SIGNAL_KINDS.includes(f)) h.signals[f] = list(value);
    else h[f] = strip(value);
  }
  h.vendor ??= title ? title.replace(/^#\s+/, '').trim() : null;
  return h;
}

// The header only: everything before the first gotcha heading (what the hook shim reads).
export function readHeader(path) {
  const md = readFileSync(path, 'utf8');
  const cut = md.search(/^##\s/m);
  return parseHeader((cut === -1 ? md : md.slice(0, cut)).split('\n'));
}

export function parseSheet(md) {
  const lines = md.split('\n');
  const first = lines.findIndex((l) => /^##\s/.test(l));
  const header = parseHeader(first === -1 ? lines : lines.slice(0, first));
  const entries = [];
  let cur = null;
  for (const l of first === -1 ? [] : lines.slice(first)) {
    const m = /^##\s+([a-z0-9-]+)[:\s.—–-]*\s*(.*)$/.exec(l);
    if (m) {
      cur = { id: m[1], title: m[2].trim(), fields: {}, lines: [] };
      entries.push(cur);
    } else if (cur) cur.lines.push(l);
  }
  for (const e of entries) {
    for (const [label, value] of tableRows(e.lines)) if (FIELDS[label]) e.fields[FIELDS[label]] = value;
    e.drop = /^yes$/i.test(strip(e.fields.drop ?? ''));
    delete e.lines;
  }
  return { ...header, entries };
}

const idNum = (id) => {
  const m = /-(p?)(\d+)$/.exec(id);
  return m ? [m[1] ? 1 : 0, Number(m[2])] : [2, 0];
};
const byId = (a, b) => idNum(a.id)[0] - idNum(b.id)[0] || idNum(a.id)[1] - idNum(b.id)[1];

const sheetPath = (dir, key) => join(dir, `${key}.md`);
export function loadSheet(dir, key) {
  const p = sheetPath(dir, key);
  return existsSync(p) ? parseSheet(readFileSync(p, 'utf8')) : null;
}

const COMPLETE = ['looks_like', 'why', 'rule', 'check', 'source', 'date'];

// Merge one key's shipped and project sheets (specs/gotchas.md section 3.2).
export function merge(key, shipped, project) {
  const findings = [];
  const dropped = [];
  const entries = (shipped?.entries ?? []).slice().sort(byId).map((e) => ({ ...e, origin: 'shipped' }));
  const shippedIds = new Set(entries.map((e) => e.id));
  const extra = [];
  for (const e of project?.entries ?? []) {
    const isP = /-p\d+$/.test(e.id);
    if (!e.id.startsWith(`${key}-`)) {
      findings.push(`${e.id}: the id does not start with "${key}-"; entry ignored`);
      continue;
    }
    if (e.drop) {
      if (!shippedIds.has(e.id)) findings.push(`${e.id}: drop names an id the shipped sheet does not have; ignored`);
      else if (!e.fields.reason || e.fields.reason.trim().split(/\s+/).length < 3) findings.push(`${e.id}: drop without a reason of at least three words is ignored`);
      else if (credentialClass(e.fields.reason)) findings.push(`${e.id}: drop withheld, its reason matches a credential pattern (${credentialClass(e.fields.reason)})`);
      else {
        const i = entries.findIndex((x) => x.id === e.id);
        dropped.push({ id: e.id, title: entries[i].title, reason: e.fields.reason });
        entries.splice(i, 1);
      }
      continue;
    }
    const cls = Object.values(e.fields).map(credentialClass).find(Boolean) ?? credentialClass(e.title);
    if (cls) {
      findings.push(`${e.id}: withheld, it matches a credential pattern (${cls})`);
      continue;
    }
    const gaps = COMPLETE.filter((f) => !e.fields[f]);
    if (gaps.length) {
      findings.push(`${e.id}: unparsable project entry, missing ${gaps.join(', ')}`);
      continue;
    }
    if (!isP && shippedIds.has(e.id)) {
      const i = entries.findIndex((x) => x.id === e.id);
      if (i !== -1) entries[i] = { ...e, origin: 'project' };
    } else {
      if (!isP) findings.push(`${e.id}: names a shipped id the shipped sheet does not have; kept as a project entry, renumber it as a p id`);
      extra.push({ ...e, origin: 'project' });
    }
  }
  const signals = {};
  for (const k of SIGNAL_KINDS) signals[k] = [...new Set([...(shipped?.signals[k] ?? []), ...(project?.signals[k] ?? [])])];
  return {
    key,
    vendor: shipped?.vendor ?? project?.vendor ?? key,
    signals,
    entries: [...entries, ...extra.sort(byId)],
    dropped,
    findings,
  };
}

const FIELD_LABELS = [['looks_like', 'What it looks like'], ['why', 'Why it happens'], ['rule', 'Rule to follow'], ['check', 'How to check'], ['source', 'Source'], ['unconfirmed', 'Not confirmed'], ['date', 'Date'], ['rules', 'Rules']];

export function render(m) {
  const out = [`# ${m.vendor} (${m.key})`, '', `Signals: ${SIGNAL_KINDS.filter((k) => m.signals[k].length).map((k) => `${k}: ${m.signals[k].join(', ')}`).join('; ') || 'none'}`];
  for (const e of m.entries) {
    out.push('', `## ${e.id} ${e.title} (origin: ${e.origin})`);
    for (const [f, label] of FIELD_LABELS) if (e.fields[f]) out.push(`- ${label}: ${e.fields[f]}`);
  }
  if (!m.entries.length) out.push('', 'No entries.');
  if (m.dropped.length) out.push('', 'Dropped by the project:', ...m.dropped.map((d) => `- ${d.id} ${d.title}: ${d.reason}`));
  if (m.findings.length) out.push('', 'Findings:', ...m.findings.map((f) => `- ${f}`));
  return out.join('\n');
}

const keysIn = (dir) => {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.md') && KEY_RE.test(f.slice(0, -3))).map((f) => f.slice(0, -3));
  } catch {
    return [];
  }
};

// Vendor keys of the constitution's picks (catalog Picks data).
export function pickedKeys(con) {
  const keys = new Set();
  for (const p of Object.values(con?.picks ?? {})) for (const k of p.option?.vendor_keys ?? []) keys.add(k);
  return keys;
}

// The index of `gotchas_get` with no keys.
export function index(root, con, all = false) {
  const shipped = new Set(keysIn(shippedDir()));
  const project = new Set(keysIn(projectDir(root)));
  const picked = pickedKeys(con);
  const keys = new Set([...picked, ...project, ...(all ? shipped : [])]);
  return [...keys].sort().map((key) => {
    const s = shipped.has(key) ? loadSheet(shippedDir(), key) : null;
    const p = project.has(key) ? loadSheet(projectDir(root), key) : null;
    const m = merge(key, s, p);
    return { key, vendor: m.vendor, signals: m.signals, picked: picked.has(key), shipped: Boolean(s), project: Boolean(p), entries: m.entries.length };
  });
}

// ---------- signal matching (section 2.4), used by the hook shim ----------

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ID = 'A-Za-z0-9_$';

function token(text, name, caseSensitive = true) {
  if (name.endsWith('/')) return new RegExp(`(?<![${ID}@/.-])${esc(name)}`, caseSensitive ? '' : 'i').test(text);
  return new RegExp(`(?<![${ID}@/.-])${esc(name)}(?![${ID}-])`, caseSensitive ? '' : 'i').test(text);
}

// Does a write (paths and content) touch this sheet's vendor?
export function matches(signals, paths, content) {
  const c = content ?? '';
  for (const f of signals.files) if (paths.some((p) => (f.endsWith('/') ? p.includes(f) || p.startsWith(f) : p === f || p.endsWith(`/${f}`)))) return true;
  if (!c) return false;
  for (const p of signals.packages) if (token(c, p)) return true;
  for (const n of signals.names) if (token(c, n)) return true;
  for (const h of signals.hosts) if (new RegExp(`(?<![A-Za-z0-9-])(?:[A-Za-z0-9-]+\\.)*${esc(h)}(?![A-Za-z0-9-])`, 'i').test(c)) return true;
  for (const e of signals.env) if (new RegExp(`(?<![${ID}])${esc(e)}`).test(c)) return true;
  return false;
}

// Every sheet header (shipped and project), merged signals per key.
export function allHeaders(root) {
  const out = new Map();
  for (const dir of [shippedDir(), projectDir(root)])
    for (const key of keysIn(dir)) {
      try {
        const h = readHeader(sheetPath(dir, key));
        const cur = out.get(key) ?? { key, vendor: h.vendor ?? key, signals: Object.fromEntries(SIGNAL_KINDS.map((k) => [k, []])) };
        for (const k of SIGNAL_KINDS) cur.signals[k] = [...new Set([...cur.signals[k], ...h.signals[k]])];
        out.set(key, cur);
      } catch {}
    }
  return [...out.values()];
}
