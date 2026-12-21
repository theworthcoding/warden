// specs/mcp-server.md section 13 tests 4 (on real evidence), 5, 6, 7, 8, 10 and 13 (EVALS.md S-04..S-08, S-10, S-13).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIN, server, state, editState, editLocal, readJson, started, jumpTo, report, writeConstitution, CONSTITUTION, checkpointStage } from './helpers.js';
import { runFile } from '../src/probe.js';
import { Refusal, dueNags } from '../src/gate.js';
import { catalog } from '../src/catalog.js';

process.env.WARDEN_GOTCHAS_DIR = fileURLToPath(new URL('./fixtures/gotchas', import.meta.url));

// A local HTTP server for probes: no test reaches another host.
let hits = [];
const http = createServer((req, res) => {
  hits.push(req.url);
  const secure = { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin', 'x-request-id': 'abc123' };
  if (req.url === '/health') return res.writeHead(200, secure).end('{"status":"ok"}');
  if (req.url === '/away') return res.writeHead(302, { location: 'http://example.com/' }).end();
  if (req.url === '/') return res.writeHead(200, { ...secure, 'content-type': 'text/html' }).end('<html><a href="/privacy">p</a></html>');
  res.writeHead(404).end('not found');
});
await new Promise((r) => http.listen(0, '127.0.0.1', r));
const PORT = http.address().port;
after(() => http.close());

const md = () => CONSTITUTION.replace('http://localhost:8080', `http://127.0.0.1:${PORT}`);
const cp = (s) => s.call('checkpoint_record', { ...checkpointStage(s.dir), summary: 'done', lines: ['ok'] });
const SAMPLES = {
  'private key': '-----BEGIN ' + 'RSA PRIVATE KEY-----\nMIIEow',
  'live payment key': 'sk_' + 'live_' + '4eC39HqLyjWDarjtT1zdp7dc',
  'cloud access key id': 'AKIA' + 'IOSFODNN7EXAMPLE',
  'git host token': 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8',
  'chat token': 'xoxb-' + '123456789012-abcdefABCDEF',
  'secret assignment': 'API_SECRET=' + 'q8Zr3kT9wL2mN5vB7xC1aS4d',
};

async function at(stage) {
  const s = await started();
  writeConstitution(s.dir, md());
  jumpTo(s.dir, stage);
  return s;
}

test('the tool list has eighteen tools', async () => {
  const { toolList } = await import('../src/tools.js');
  assert.equal(toolList().length, 18);
});

// Test 4 on real evidence (S-04)
test('foundation completes on real evidence: probes against a local server and recorded command evidence', async () => {
  const s = await at('foundation');
  await s.call('stage_next');
  for (const id of ['SEC-05', 'OPS-01', 'BUG-02']) {
    const r = await s.call('probe_run', { rule: id });
    assert.match(r.text, new RegExp(`Probe for ${id} passed`), r.text);
    assert.equal(state(s.dir).rules[id].evidence.by, 'server');
  }
  for (const id of ['LOG-02', 'LOG-03', 'SEC-04']) {
    const r = await s.call('evidence_record', { rule: id, command: 'npm test -- ' + id, exit: 0, lines: ['1 passing'] });
    assert.match(r.text, /now proven/, r.text);
  }
  await cp(s);
  const r = await s.call('stage_complete');
  assert.equal(r.isError, false, r.text);
});

// Test 5 (S-05)
test('probe_run refuses a host outside the allowed set and a secrets path for "contains"; reports a cross-host redirect', async () => {
  const s = await at('foundation');
  await s.call('stage_next');
  hits = [];
  let r = await s.call('probe_run', { rule: 'SEC-05', base: 'http://example.com' });
  assert.match(r.text, /host example\.com is not allowed/);
  assert.match(r.text, /No connection was opened/);
  r = await s.call('probe_run', { rule: 'SEC-05', base: `http://127.0.0.1:${PORT}/away` });
  assert.doesNotMatch(r.text, /not allowed/);

  assert.throws(() => runFile({ type: 'file', checks: [{ check: 'contains', path_any: ['.env'], patterns: ['X'] }] }, s.dir), Refusal);
  assert.throws(() => runFile({ type: 'file', checks: [{ check: 'contains', path_any: ['vault.txt'], patterns: ['X'] }] }, s.dir, ['vault.txt']), Refusal);
  writeFileSync(join(s.dir, '.env'), 'X=1');
  writeFileSync(join(s.dir, '.gitignore'), '.env\n');
  const ok = runFile({ type: 'file', checks: [{ check: 'exists', path_any: ['.env'] }, { check: 'ignored', path_any: ['.env'] }] }, s.dir);
  assert.equal(ok.pass, true, ok.lines.join('\n'));

  // A same-request redirect to another host is reported and not followed.
  const { runHttp } = await import('../src/probe.js');
  const { readConstitution } = await import('../src/constitution.js');
  const res = await runHttp({ base: ['local_url'], requests: [{ path: '/away', match: { status: 302 } }] }, readConstitution(s.dir));
  assert.match(res.lines.join('\n'), /redirect 302 to http:\/\/example\.com\/ reported, not followed/);
  assert.equal(res.pass, true);
});

test('probe_run refuses a rule whose stage was not served and a rule that is not a probe', async () => {
  const s = await at('foundation');
  assert.match((await s.call('probe_run', { rule: 'OPS-01' })).text, /has not been served/);
  await s.call('stage_next');
  assert.match((await s.call('probe_run', { rule: 'LOG-02' })).text, /not by a probe/);
});

test('a failed probe leaves the rule open and reports the response', async () => {
  const s = await at('scaffold');
  await report(s, ['stack_tools', 'secret_scanner']);
  await s.call('stage_next');
  const r = await s.call('probe_run', { rule: 'SEC-02' });
  assert.match(r.text, /FAILED/);
  assert.equal(state(s.dir).rules['SEC-02'].status, 'open');
  writeFileSync(join(s.dir, '.env'), 'X=1');
  writeFileSync(join(s.dir, '.gitignore'), '.env\n');
  writeFileSync(join(s.dir, '.env.example'), 'X=');
  assert.match((await s.call('probe_run', { rule: 'SEC-02' })).text, /passed/);
});

// Test 6 (S-06)
test('evidence_record refuses a probe rule, a contradicting exit code and every sample credential class', async () => {
  const s = await at('foundation');
  await s.call('stage_next');
  assert.match((await s.call('evidence_record', { rule: 'SEC-05', command: 'curl', exit: 0, lines: ['x'] })).text, /proven by a probe/);
  assert.match((await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 1, lines: ['1 failing'] })).text, /Exit code 1 contradicts/);
  assert.match((await s.call('evidence_record', { rule: 'LOG-02', exit: 0, lines: ['x'] })).text, /needs "command"/);
  for (const [cls, sample] of Object.entries(SAMPLES)) {
    const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: [`output ${sample} end`] });
    assert.match(r.text, new RegExp(`credential pattern \\(${cls}\\)`), cls);
    assert.ok(!r.text.includes(sample), cls);
  }
  const files = ['state.json', 'log.jsonl', 'local.json'].map((f) => readFileSync(join(s.dir, '.warden', f), 'utf8')).join('\n');
  for (const sample of Object.values(SAMPLES)) assert.ok(!files.includes(sample.slice(0, 20)));
  assert.equal(state(s.dir).rules['LOG-02'].status, 'open');
});

test('attest evidence needs the question and a yes', async () => {
  const s = await at('operate');
  editState(s.dir, (st) => (st.stages.operate.status = 'served'));
  assert.match((await s.call('evidence_record', { rule: 'OPS-03', lines: ['x'], answer: 'yes' })).text, /needs "question"/);
  assert.match((await s.call('evidence_record', { rule: 'OPS-03', lines: ['x'], question: 'Did the alert arrive?', answer: 'not yet' })).text, /not a yes/);
  const r = await s.call('evidence_record', { rule: 'OPS-03', lines: ['alert seen'], question: 'Did the alert arrive?', answer: 'Yes' });
  assert.match(r.text, /now proven \(evidence by developer/);
});

// Test 7 (S-07)
test('a MUST waiver without a grant is refused while a hook is active, naming the line and the waive subcommand; accepted unattested when no hook', async () => {
  const s = await at('foundation');
  editLocal(s.dir, (l) => (l.session.tool_hook_seen = new Date().toISOString()));
  let r = await s.call('waiver_record', { target: 'SEC-05', reason: 'we serve only an API with no pages' });
  assert.equal(r.isError, true);
  assert.match(r.text, /warden waive SEC-05: <their reason>/);
  assert.match(r.text, /run in their own terminal: warden waive SEC-05 "<their reason>"/);
  assert.equal(state(s.dir).rules['SEC-05'].status, 'open');

  editLocal(s.dir, (l) => (l.session.tool_hook_seen = new Date(Date.now() - 5 * 60_000).toISOString()));
  r = await s.call('waiver_record', { target: 'SEC-05', reason: 'we serve only an API with no pages' });
  assert.equal(r.isError, false, r.text);
  assert.equal(state(s.dir).rules['SEC-05'].waiver.attested, 'no');
  assert.match(readFileSync(join(s.dir, 'warden.md'), 'utf8'), /\| SEC-05 \| MUST \| we serve only an API with no pages \| \d{4}-\d{2}-\d{2} \| no \|/);
  assert.match((await s.call('doctor')).text, /Unattested waivers: SEC-05/);
});

test('a SHOULD waiver without a grant is stored unattested even with a hook active; short reasons are refused', async () => {
  const s = await at('foundation');
  editLocal(s.dir, (l) => (l.session.tool_hook_seen = new Date().toISOString()));
  assert.match((await s.call('waiver_record', { target: 'SEC-09', reason: 'no' })).text, /at least 15 characters and three words/);
  const r = await s.call('waiver_record', { target: 'SEC-09', reason: 'there are no forms in this app' });
  assert.equal(r.isError, false, r.text);
  assert.equal(state(s.dir).rules['SEC-09'].waiver.attested, 'no');
});

// Test 8 (S-08)
test("a grant's reason replaces the reason passed by the agent, byte for byte, and the grant is consumed", async () => {
  const s = await at('foundation');
  const typed = 'API only: there are no HTML pages — none at all';
  editLocal(s.dir, (l) => {
    l.session.tool_hook_seen = new Date().toISOString();
    l.grants = [{ target: 'SEC-05', reason: typed, at: new Date().toISOString() }];
  });
  const r = await s.call('waiver_record', { target: 'SEC-05', reason: 'the agent wrote this other reason' });
  assert.equal(r.isError, false, r.text);
  const w = state(s.dir).rules['SEC-05'].waiver;
  assert.equal(w.reason, typed);
  assert.equal(w.attested, 'hook');
  assert.deepEqual(readJson(s.dir, 'local.json').grants, []);
});

test('an expired grant is not used', async () => {
  const s = await at('foundation');
  editLocal(s.dir, (l) => {
    l.session.tool_hook_seen = new Date().toISOString();
    l.grants = [{ target: 'SEC-05', reason: 'typed a day and more ago', at: new Date(Date.now() - 25 * 3600_000).toISOString() }];
  });
  assert.match((await s.call('waiver_record', { target: 'SEC-05', reason: 'the agent wrote this other reason' })).text, /only the developer waives/);
});

test('a domain waiver applies to every rule of the domain', async () => {
  const s = await at('foundation');
  const r = await s.call('waiver_record', { target: 'growth', reason: 'an internal tool with no public pages', revisit: '2027-06-01' });
  assert.equal(r.isError, false, r.text);
  const ids = catalog().rules.filter((x) => x.domain === 'growth').map((x) => x.id);
  for (const id of ids) assert.equal(state(s.dir).rules[id].status, 'waived', id);
});

test('the waive subcommand records an attested terminal waiver', async () => {
  const s = await at('foundation');
  const r = spawnSync(process.execPath, [BIN, 'waive', 'SEC-05', 'we serve only an API', 'with no pages'], { cwd: s.dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(state(s.dir).rules['SEC-05'].waiver.attested, 'terminal');
  assert.equal(state(s.dir).rules['SEC-05'].waiver.reason, 'we serve only an API with no pages');
  assert.match(readFileSync(join(s.dir, 'warden.md'), 'utf8'), /\| SEC-05 \| MUST \| .* \| terminal \|/);
  assert.equal(spawnSync(process.execPath, [BIN, 'waive', 'SEC-05', 'short'], { cwd: s.dir }).status, 1);
  assert.equal(spawnSync(process.execPath, [BIN, 'waive'], { cwd: s.dir }).status, 2);
});

test('rule_reopen refuses open and not_applicable rules and clears evidence', async () => {
  const s = await at('foundation');
  await s.call('stage_next');
  assert.match((await s.call('rule_reopen', { rule: 'LOG-02', reason: 'x' })).text, /open already/);
  editState(s.dir, (st) => (st.rules['LOG-02'] = { status: 'not_applicable' }));
  assert.match((await s.call('rule_reopen', { rule: 'LOG-02', reason: 'x' })).text, /not applicable/);
  await s.call('evidence_record', { rule: 'LOG-03', command: 't', exit: 0, lines: ['ok'] });
  await s.call('rule_reopen', { rule: 'LOG-03', reason: 'second proof failed' });
  assert.deepEqual(state(s.dir).rules['LOG-03'], { status: 'open' });
});

test('in the verify stage a second proof sets reverified_seq, and verify completes only with second proofs', async () => {
  const s = await at('verify');
  editState(s.dir, (st) => {
    for (const r of catalog().rules) if (r.level === 'must') st.rules[r.id] = { status: 'waived', waiver: { reason: 'fixture waiver for test', attested: 'terminal', seq: 1 } };
    st.rules['LOG-02'] = { status: 'proven', evidence: { kind: 'command', by: 'agent', seq: 1, at: new Date().toISOString(), command: 't', exit: 0, lines: ['ok'] } };
  });
  await s.call('stage_next');
  await cp(s);
  assert.match((await s.call('stage_complete')).text, /LOG-02 has no second proof/);
  const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: ['1 passing'] });
  assert.match(r.text, /proven again/);
  const rec = state(s.dir).rules['LOG-02'];
  assert.equal(rec.evidence.command, 't', 'first evidence kept');
  assert.ok(rec.evidence.reverified_seq > state(s.dir).stages.verify.served_seq);
  assert.equal((await s.call('stage_complete')).isError, false);
});

test('evidence with fresh_for turns stale when it ages past the window', async () => {
  const s = await at('deploy');
  editState(s.dir, (st) => (st.rules['SHIP-06'] = { status: 'proven', evidence: { kind: 'command', by: 'agent', seq: 1, at: new Date(Date.now() - 91 * 86_400_000).toISOString(), lines: ['x'] } }));
  assert.match((await s.call('rule_list', { status: 'stale' })).text, /SHIP-06/);
});

test('owed_update adds items, refuses done without evidence, and marks done', async () => {
  const s = await started();
  let r = await s.call('owed_update', { action: 'add', text: 'choose payments when something is sold', who: 'developer', trigger: 'first product to sell' });
  assert.match(r.text, /O-1 \[owed\]/);
  assert.match((await s.call('owed_update', { action: 'done', id: 'O-1' })).text, /needs "evidence"/);
  r = await s.call('owed_update', { action: 'done', id: 'O-1', evidence: ['payments pick recorded in warden.md'] });
  assert.match(r.text, /O-1 \[done\]/);
});

test('nags rank MUST before capability before SHOULD before owed; the due line shows three and the count of the rest; counters rise once per session', async () => {
  const s = await at('foundation');
  await report(s, ['payments'], 'not_ok');
  editState(s.dir, (st) => {
    st.owed.push({ id: 'O-1', text: 'renew the domain', who: 'developer', status: 'owed' });
    st.rules['SEC-04'] = { status: 'waived', waiver: { reason: 'unattested fixture reason', attested: 'no', seq: 1 } };
  });
  const st = state(s.dir);
  const nags = dueNags(st, readJson(s.dir, 'local.json'), null);
  const groups = nags.map((n) => n.group);
  assert.deepEqual(groups, [...groups].sort((a, b) => ['must', 'capability', 'should', 'owed'].indexOf(a) - ['must', 'capability', 'should', 'owed'].indexOf(b)));
  assert.equal(groups[0], 'must');
  assert.ok(groups.includes('capability') && groups.includes('should') && groups.includes('owed'));
  const r = await s.call('state');
  const due = r.text.split('\n').find((l) => l.startsWith('Due: '));
  assert.ok(due, r.text);
  assert.match(due, new RegExp(`and ${nags.length - 3} more`));
  const before = readJson(s.dir, 'local.json').nags['SEC-04:unattested'].sessions;
  await s.call('state');
  assert.equal(readJson(s.dir, 'local.json').nags['SEC-04:unattested'].sessions, before, 'once per session');
});

// Test 10 (S-10)
test('catalog_update adopt is refused without a preview, and turns changed rules stale and added rules open without reopening a stage', async () => {
  const s = await at('foundation');
  editState(s.dir, (st) => {
    st.catalog_version = '0.9.0';
    st.rules['LOG-02'] = { status: 'proven', evidence: { kind: 'command', by: 'agent', seq: 1, at: new Date().toISOString(), lines: ['ok'] } };
    delete st.rules['AUTH-01'];
    st.rules['OLD-01'] = { status: 'proven' };
  });
  const completed = Object.entries(state(s.dir).stages).filter(([, v]) => v.status === 'complete').map(([k]) => k);
  assert.match((await s.call('catalog_update', { mode: 'adopt' })).text, /mode preview in this session first/);
  const p = await s.call('catalog_update', { mode: 'preview' });
  assert.match(p.text, /Added \(become open\): AUTH-01 \(MUST, product\)/);
  assert.match(p.text, /Removed \(kept in state, leave every list\): OLD-01/);
  const a = await s.call('catalog_update', { mode: 'adopt' });
  assert.equal(a.isError, false, a.text);
  const st = state(s.dir);
  assert.equal(st.rules['LOG-02'].status, 'stale');
  assert.equal(st.rules['AUTH-01'].status, 'open');
  assert.ok(st.rules['OLD-01']);
  assert.equal(st.catalog_version, catalog().version);
  assert.deepEqual(Object.entries(st.stages).filter(([, v]) => v.status === 'complete').map(([k]) => k), completed);
  assert.doesNotMatch((await s.call('rule_list')).text, /OLD-01/);
  assert.match((await s.call('catalog_update', { mode: 'preview' })).text, /No newer catalog/);
});

// Test 13 (S-13)
test('gotchas_get: index, replace, drop with reason, drop without reason, p entry, bad keys, withheld credential, fetched marks', async () => {
  const s = await at('foundation');
  let r = await s.call('gotchas_get');
  assert.match(r.text, /- stripe \(Stripe\): pick; sheets: shipped; 3 entries/);
  assert.match(r.text, /- resend \(Resend\): pick/);
  const pdir = join(s.dir, '.warden', 'gotchas');
  mkdirSync(pdir, { recursive: true });
  const row = (id, title, extra = '') => `## ${id} ${title}\n\n| Field | Value |\n|---|---|\n${extra}`;
  const full = (src = 'found in this project, review finding') => `| What it looks like | a |\n| Why it happens | b |\n| Rule to follow | c |\n| How to check | d |\n| Source | ${src} |\n| Date | 2026-12-22 |\n`;
  writeFileSync(join(pdir, 'stripe.md'), [
    '# Stripe\n\n| Field | Value |\n|---|---|\n| Key | stripe |\n| Files | billing/ |\n',
    row('stripe-1', 'Our own wording', full()),
    row('stripe-2', 'Dropped', '| Drop | yes |\n| Reason | we never use test keys here |\n'),
    row('stripe-3', 'Drop without reason', '| Drop | yes |\n'),
    row('stripe-p1', 'Project trap', full()),
    row('stripe-p2', 'Leaky', full('found in this project, key ' + SAMPLES['live payment key'])),
  ].join('\n'));
  r = await s.call('gotchas_get', { keys: ['stripe', 'nosuch'] });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /## stripe-1 Our own wording \(origin: project\)/);
  assert.doesNotMatch(r.text, /## stripe-2/);
  assert.match(r.text, /Dropped by the project:\n- stripe-2 Test keys in production: we never use test keys here/);
  assert.match(r.text, /## stripe-3 Idempotency keys reused \(origin: shipped\)/);
  assert.match(r.text, /stripe-3: drop without a reason of at least three words is ignored/);
  assert.match(r.text, /## stripe-p1 Project trap \(origin: project\)/);
  assert.match(r.text, /stripe-p2: withheld, it matches a credential pattern \(live payment key\)/);
  assert.ok(!r.text.includes(SAMPLES['live payment key']));
  assert.match(r.text, /files: billing\//, 'signals are the union');
  assert.match(r.text, /Unknown keys \(no sheet\): nosuch/);
  assert.equal(readJson(s.dir, 'local.json').session.gotchas.stripe, 'fetched');
  for (const bad of ['../stripe', 'stripe.md', 'a/b']) assert.match((await s.call('gotchas_get', { keys: [bad] })).text, /not lower case letters, digits and hyphens/);
  r = await s.call('gotchas_get', { keys: ['nosuch'] });
  assert.match(r.text, /No shipped or project sheet for nosuch\. Index keys: cloudflare-r2, github, posthog, railway, resend, stripe\./);
  const status = spawnSync('git', ['status', '--porcelain', '.warden/gotchas'], { cwd: s.dir, encoding: 'utf8' }).stdout;
  assert.match(status, /\?\? \.warden\/gotchas\//, 'only the test wrote the sheet');
});

test('dns probe: refuses a name outside the production domain; matches SPF, DKIM and DMARC through a stub resolver', async () => {
  const { runDns } = await import('../src/probe.js');
  const { readConstitution } = await import('../src/constitution.js');
  const s = await at('product');
  const con = readConstitution(s.dir);
  const probe = catalog().ruleById.get('EML-01').proof.probe;
  const records = {
    'send.example.test': [['v=spf1 include:amazonses.com ~all']],
    'resend._domainkey.example.test': [['p=MIGf']],
    '_dmarc.example.test': [['v=DMARC1; p=quarantine']],
  };
  const stub = { resolveTxt: async (n) => (records[n] ? records[n] : Promise.reject(new Error('ENODATA'))), resolveCname: async () => Promise.reject(new Error('ENODATA')) };
  await assert.rejects(runDns(probe, con, 'evil.test', {}, stub), /not the production domain/);
  const ok = await runDns(probe, con, 'example.test', {}, stub);
  assert.equal(ok.pass, true, ok.lines.join('\n'));
  delete records['_dmarc.example.test'];
  const bad = await runDns(probe, con, 'example.test', {}, stub);
  assert.equal(bad.pass, false);
});
