// Regression tests for the findings of REVIEW-1-codex.md (lane E). Each test fails on the code before its fix.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs, { writeFileSync, readFileSync, mkdirSync, existsSync, utimesSync, symlinkSync, renameSync, unlinkSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIN, tempDir, server, state, editState, editLocal, readJson, started, jumpTo, report, writeConstitution, CONSTITUTION } from './helpers.js';
import { P } from './fixtures/hooks/payloads.js';
import { Store, StateError } from '../src/store.js';
import { credentialClass, ruleStatus, neededCapabilities } from '../src/gate.js';
import { catalog } from '../src/catalog.js';
import { readConstitution } from '../src/constitution.js';
import { runDns } from '../src/probe.js';
import { handle } from '../src/mcp.js';

process.env.WARDEN_GOTCHAS_DIR = fileURLToPath(new URL('./fixtures/gotchas', import.meta.url));
const SAMPLE = 'sk_' + 'live_' + '4eC39HqLyjWDarjtT1zdp7dc';

const http = createServer((req, res) => {
  if (req.url === '/health') return res.writeHead(200, { location: `/cb?k=${SAMPLE}` }).end('{"status":"ok"}');
  res.writeHead(404).end('not found');
});
await new Promise((r) => http.listen(0, '127.0.0.1', r));
const PORT = http.address().port;
after(() => http.close());
const md = () => CONSTITUTION.replace('http://localhost:8080', `http://127.0.0.1:${PORT}`);

async function at(stage, constitution = md()) {
  const s = await started();
  writeConstitution(s.dir, constitution);
  jumpTo(s.dir, stage);
  return s;
}
const served = (dir, stage) => editState(dir, (st) => (st.stages[stage].status = 'served'));
const allFiles = (dir) => ['state.json', 'log.jsonl', 'local.json'].map((f) => (existsSync(join(dir, '.warden', f)) ? readFileSync(join(dir, '.warden', f), 'utf8') : '')).join('\n') + readFileSync(join(dir, 'warden.md'), 'utf8');

// Patch a node:fs function for the duration of fn; ESM importers see the patch through syncBuiltinESMExports.
function withFs(name, wrap, fn) {
  const orig = fs[name];
  fs[name] = wrap(orig);
  syncBuiltinESMExports();
  const restore = () => {
    fs[name] = orig;
    syncBuiltinESMExports();
  };
  try {
    const r = fn();
    if (r?.then) return r.finally(restore);
    restore();
    return r;
  } catch (e) {
    restore();
    throw e;
  }
}

function rawHook(agent, event, payload, opts = {}) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [BIN, 'hook', agent, event], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', timeout: 8000, ...opts });
  return { status: r.status, out: r.stdout ? JSON.parse(r.stdout) : null, ms: Date.now() - t, stderr: r.stderr };
}

// ---------- P1 ----------

test('P1-1 lock: a holder whose lock was taken over as stale does not remove the new holder\'s lock', () => {
  const dir = tempDir();
  const a = new Store(dir);
  const b = new Store(dir);
  a.lock();
  const old = (Date.now() - 60_000) / 1000;
  utimesSync(a.lockPath, old, old);
  b.lock();
  a.unlock();
  assert.ok(existsSync(b.lockPath), 'b still holds the lock');
  b.unlock();
  assert.ok(!existsSync(b.lockPath));
});

test('P1-1 lock: breaking a stale lock never removes a fresh lock another process took in between', () => {
  const dir = tempDir();
  const s = new Store(dir);
  mkdirSync(s.dir, { recursive: true });
  writeFileSync(s.lockPath, 'stale');
  const old = (Date.now() - 60_000) / 1000;
  utimesSync(s.lockPath, old, old);
  let swapped = false;
  withFs('statSync', (orig) => function (p, ...rest) {
    const st = orig.call(this, p, ...rest);
    if (!swapped && p === s.lockPath) {
      // Another process breaks the stale lock and takes a fresh one right after this stat.
      swapped = true;
      unlinkSync(p);
      writeFileSync(p, 'other');
    }
    return st;
  }, () => assert.throws(() => s.lock({ waitMs: 300 }), StateError));
  assert.equal(readFileSync(s.lockPath, 'utf8'), 'other', 'the other process still holds its lock');
});

test('P1-2 waiver: a failed state write leaves no waiver row in warden.md', async () => {
  const s = await at('foundation');
  const before = readFileSync(join(s.dir, 'warden.md'), 'utf8');
  const statePath = join(s.dir, '.warden', 'state.json');
  await withFs('renameSync', (orig) => function (from, to) {
    if (to === statePath) throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    return orig.call(this, from, to);
  }, () => assert.rejects(s.call('waiver_record', { target: 'SEC-09', reason: 'there are no forms in this app' }), /ENOSPC/));
  assert.equal(readFileSync(join(s.dir, 'warden.md'), 'utf8'), before);
  assert.notEqual(state(s.dir).rules['SEC-09'].status, 'waived');
});

test('P1-3 verify: a MUST rule of an earlier stage reopened after a failed second proof blocks verify', async () => {
  const s = await at('verify');
  await report(s, catalog().capabilities.map((c) => c.id));
  editState(s.dir, (st) => {
    for (const r of catalog().rules) if (r.level === 'must') st.rules[r.id] = { status: 'waived', waiver: { reason: 'test fixture waiver here', attested: 'terminal', seq: 1 } };
    st.rules['LOG-02'] = { status: 'proven', evidence: { kind: 'command', by: 'agent', command: 'npm test', exit: 0, lines: ['ok'], seq: 1, at: new Date().toISOString() } };
  });
  await s.call('stage_next');
  assert.equal((await s.call('rule_reopen', { rule: 'LOG-02', reason: 'the second proof failed' })).isError, false);
  await s.call('checkpoint_record', { stage: 'verify', summary: 'verified', lines: ['ok'] });
  const r = await s.call('stage_complete');
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /LOG-02/);
});

test('P1-4 checkpoint: the call names the stage it checkpoints, and a different stage is refused', async () => {
  const s = await at('foundation');
  await report(s, catalog().capabilities.map((c) => c.id));
  await s.call('stage_next');
  let r = await s.call('checkpoint_record', { stage: 'scaffold', summary: 'scaffold done', lines: ['ok'] });
  assert.equal(r.isError, true);
  assert.match(r.text, /not the current stage/);
  assert.equal(state(s.dir).stages.foundation.checkpoint_seq, undefined);
  r = await s.call('checkpoint_record', { stage: 'foundation', summary: 'foundation done', lines: ['ok'] });
  assert.equal(r.isError, false, r.text);
});

test('P1-5 symlinks: the file probe refuses a link out of the repository and a link to a secrets file', async () => {
  const s = await at('operate');
  served(s.dir, 'operate');
  const headings = '# Deploy\n# Roll back\n# Restore\n# Rotate\n# Logs\n# Vendor contacts\n';
  const outside = join(tempDir(), 'notes.md');
  writeFileSync(outside, headings);
  symlinkSync(outside, join(s.dir, 'RUNBOOK.md'));
  let r = await s.call('probe_run', { rule: 'OPS-04' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /outside the repository/);
  unlinkSync(join(s.dir, 'RUNBOOK.md'));
  writeFileSync(join(s.dir, '.env'), headings);
  symlinkSync(join(s.dir, '.env'), join(s.dir, 'RUNBOOK.md'));
  r = await s.call('probe_run', { rule: 'OPS-04' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /secrets list/);
  assert.equal(state(s.dir).rules['OPS-04'].status, 'open');
});

test('P1-5 symlinks: an evidence reference linking out of .warden/evidence/ is refused', async () => {
  const s = await at('foundation');
  served(s.dir, 'foundation');
  const outside = join(tempDir(), 'big.log');
  writeFileSync(outside, 'external');
  mkdirSync(join(s.dir, '.warden', 'evidence'), { recursive: true });
  symlinkSync(outside, join(s.dir, '.warden', 'evidence', 'big.log'));
  const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: ['ok'], log: '.warden/evidence/big.log' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /not inside \.warden\/evidence\//);
});

test('P1-5 symlinks: a linked .warden directory is refused, and nothing is written through it', async () => {
  const s = await at('foundation');
  const away = join(tempDir(), 'w');
  renameSync(join(s.dir, '.warden'), away);
  symlinkSync(away, join(s.dir, '.warden'));
  const before = readFileSync(join(away, 'state.json'), 'utf8');
  const r = await s.call('owed_update', { action: 'add', text: 'something owed', who: 'agent' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /symbolic link/);
  assert.equal(readFileSync(join(away, 'state.json'), 'utf8'), before);
});

test('P1-6 http: a Health path that is a full URL on another host is refused before any request', async () => {
  const s = await at('foundation', md().replace('| Health path | /health |', '| Health path | http://evil.invalid/health |'));
  served(s.dir, 'foundation');
  const r = await s.call('probe_run', { rule: 'OPS-01' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /evil\.invalid is not allowed/);
  assert.doesNotMatch(r.text, /could not connect/);
});

test('P1-7 waiver reasons: a credential in a typed waiver line, a terminal waiver or a stored grant is never written', async () => {
  const s = await at('foundation');
  // Hook capture.
  const h = rawHook('claude', 'prompt', P.claude.prompt(s.dir, `warden waive SEC-09: our key ${SAMPLE} has no forms`));
  assert.equal(h.status, 0);
  assert.deepEqual(readJson(s.dir, 'local.json').grants ?? [], []);
  assert.match(h.out.hookSpecificOutput.additionalContext, /credential pattern \(live payment key\)/);
  assert.ok(!JSON.stringify(h.out).includes(SAMPLE));
  // Terminal.
  const t = spawnSync(process.execPath, [BIN, 'waive', 'SEC-09', `our key ${SAMPLE} has no forms`], { cwd: s.dir, encoding: 'utf8' });
  assert.equal(t.status, 1, t.stdout);
  assert.match(t.stderr, /credential pattern \(live payment key\)/);
  assert.ok(!t.stderr.includes(SAMPLE));
  // A grant already in local.json (written by an older shim, or by hand).
  editLocal(s.dir, (l) => (l.grants = [{ target: 'SEC-09', reason: `our key ${SAMPLE} has no forms`, at: new Date().toISOString() }]));
  const r = await s.call('waiver_record', { target: 'SEC-09', reason: 'there are no forms in this app' });
  assert.ok(!r.text.includes(SAMPLE));
  assert.ok(!allFiles(s.dir).replace(readFileSync(join(s.dir, '.warden', 'local.json'), 'utf8'), '').includes(SAMPLE), 'state, log and warden.md stay clean');
});

// ---------- P2 ----------

test('P2-1 hook: a held lock makes the hook answer within its budget, not after 20 seconds', async () => {
  const s = await at('foundation');
  writeFileSync(join(s.dir, '.warden', 'lock'), 'held');
  try {
    const h = rawHook('claude', 'pre_tool', P.claude.write(s.dir, 'src/a.js', 'x'));
    assert.equal(h.status, 0, `killed after ${h.ms} ms`);
    assert.ok(h.ms < 4000, `${h.ms} ms`);
    assert.match(h.out.systemMessage, /Warden hook error/);
  } finally {
    unlinkSync(join(s.dir, '.warden', 'lock'));
  }
});

test('P2-2 hook: with a state file that does not parse, the secrets, state and waive gates still deny', async () => {
  const s = await at('foundation');
  writeFileSync(join(s.dir, '.warden', 'state.json'), '<<<<<<< HEAD\n{');
  let h = rawHook('claude', 'pre_tool', P.claude.read(s.dir, '.env'));
  assert.equal(h.out.hookSpecificOutput?.permissionDecision, 'deny');
  assert.match(h.out.hookSpecificOutput.permissionDecisionReason, /Gate: secrets/);
  assert.match(h.out.systemMessage, /does not parse/);
  h = rawHook('claude', 'pre_tool', P.claude.shell(s.dir, 'warden waive SEC-05 "a reason of words"'));
  assert.equal(h.out.hookSpecificOutput?.permissionDecision, 'deny');
  assert.equal(readJson(s.dir, 'local.json').hook_errors, 2);
});

test('P2-3 hook: patch paths are resolved against the tool\'s working directory', async () => {
  const s = await at('foundation');
  const patch = (p) => `*** Begin Patch\n*** Update File: ${p}\n+{}\n*** End Patch\n`;
  const pay = (cwd, p) => ({ ...P.codex.write(s.dir, 'x', 'x'), cwd, tool_input: { command: patch(p) } });
  let h = rawHook('codex', 'pre_tool', pay(join(s.dir, '.warden'), 'state.json'));
  assert.equal(h.out.hookSpecificOutput?.permissionDecision, 'deny');
  assert.match(h.out.hookSpecificOutput.permissionDecisionReason, /Gate: state/);
  mkdirSync(join(s.dir, 'web'));
  h = rawHook('codex', 'pre_tool', pay(join(s.dir, 'web'), '../.warden/state.json'));
  assert.equal(h.out.hookSpecificOutput?.permissionDecision, 'deny');
});

test('P2-4 liveness: Copilot session-start and prompt hooks alone do not activate the MUST-waiver guard; a pre-tool hook on a Warden call does', async () => {
  const s = await at('foundation');
  rawHook('copilot', 'session_start', P.copilot.session_start(s.dir));
  rawHook('copilot', 'prompt', P.copilot.prompt(s.dir, 'carry on'));
  let r = await s.call('waiver_record', { target: 'SEC-05', reason: 'we serve only an API with no pages' });
  assert.equal(r.isError, false, r.text);
  assert.equal(state(s.dir).rules['SEC-05'].waiver.attested, 'no');
  rawHook('claude', 'pre_tool', P.claude.warden(s.dir));
  r = await s.call('waiver_record', { target: 'SEC-04', reason: 'we serve only an API with no pages' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /only the developer waives/);
});

test('P2-5 double run: the root registration fed a Codex payload answers in Codex form; distinct sessions are not merged', async () => {
  const s = await at('foundation');
  const root = rawHook('antigravity', 'session_start', P.codex.session_start(s.dir));
  assert.match(root.out.hookSpecificOutput?.additionalContext ?? '', /^Warden \(plugin\) says:/);
  assert.equal(root.out.injectSteps, undefined);
  assert.deepEqual(rawHook('codex', 'session_start', P.codex.session_start(s.dir)).out, {});
  const n = readJson(s.dir, 'local.json').session.count;
  const other = { ...P.claude.session_start(s.dir), session_id: 'sess-2' };
  assert.match(rawHook('claude', 'session_start', other).out.hookSpecificOutput?.additionalContext ?? '', /Warden \(plugin\) says:/);
  assert.equal(readJson(s.dir, 'local.json').session.count, n + 1);
});

test('P2-6 hook: malformed JSON from a Warden checkout is recorded for doctor', async () => {
  const s = await at('foundation');
  const h = rawHook('claude', 'pre_tool', '{not json', { cwd: s.dir });
  assert.equal(h.status, 0);
  assert.equal(readJson(s.dir, 'local.json').hook_errors, 1);
});

test('P2-7 grants: a stored grant with a missing or blank reason is not used', async () => {
  const s = await at('foundation');
  for (const [target, grant] of [['SEC-09', { target: 'SEC-09' }], ['growth', { target: 'growth', reason: '   ' }]]) {
    editLocal(s.dir, (l) => (l.grants = [{ ...grant, at: new Date().toISOString() }]));
    const r = await s.call('waiver_record', { target, reason: 'there are no forms in this app' });
    assert.equal(r.isError, false, r.text);
    const id = target === 'growth' ? catalog().rules.find((x) => x.domain === 'growth').id : target;
    const w = state(s.dir).rules[id].waiver;
    assert.equal(w.reason, 'there are no forms in this app');
    assert.equal(w.attested, 'no');
  }
});

test('P2-8 scrubber: a quoted password starting with punctuation is caught; ordinary text is not', () => {
  assert.equal(credentialClass('password = "!Zq8r3kT9wL2mN5vB7xC1"'), 'secret assignment');
  assert.equal(credentialClass("db_password: '#q8Zr3kT9wL2mN5vB7xC1aS'"), 'secret assignment');
  for (const ok of ['password: "${DB_PASSWORD_FOR_2024_ROTATION}"', 'the password is: "correct horse battery staple"', 'token: "{{ secrets.DEPLOY_TOKEN_V2_PROD }}"', 'apiKey: process.env.STRIPE_KEY_2024_LIVE', 'const cacheKey = "user:1234:profile:settings"'])
    assert.equal(credentialClass(ok), null, ok);
});

test('P2-9 replay: a credential in a probe response header never reaches state, log or the reply', async () => {
  const s = await at('foundation');
  served(s.dir, 'foundation');
  const r = await s.call('probe_run', { rule: 'OPS-01' });
  assert.match(r.text, /passed/, r.text);
  assert.ok(!r.text.includes(SAMPLE));
  assert.ok(!allFiles(s.dir).includes(SAMPLE));
});

test('P2-9 replay: a credential in a gotcha drop reason is withheld', async () => {
  const s = await at('foundation');
  const pdir = join(s.dir, '.warden', 'gotchas');
  mkdirSync(pdir, { recursive: true });
  writeFileSync(join(pdir, 'stripe.md'), `# Stripe\n\n| Field | Value |\n|---|---|\n| Key | stripe |\n\n## stripe-2 Dropped\n\n| Field | Value |\n|---|---|\n| Drop | yes |\n| Reason | we use ${SAMPLE} only here |\n`);
  const r = await s.call('gotchas_get', { keys: ['stripe'] });
  assert.ok(!r.text.includes(SAMPLE));
  assert.match(r.text, /stripe-2: drop withheld, its reason matches a credential pattern \(live payment key\)/);
});

test('P2-10 door: stage_next decides on the capability reports read under the lock', async () => {
  const s = await at('deploy');
  await report(s, catalog().capabilities.map((c) => c.id));
  const st = state(s.dir);
  const cap = neededCapabilities('deploy', st, readConstitution(s.dir))[0];
  assert.ok(cap, 'deploy needs a capability');
  const orig = Store.prototype.lock;
  Store.prototype.lock = function (...a) {
    Store.prototype.lock = orig;
    editLocal(s.dir, (l) => (l.capabilities[cap] = { status: 'not_ok', detail: 'signed out', at: new Date().toISOString() }));
    return orig.apply(this, a);
  };
  try {
    const r = await s.call('stage_next');
    assert.equal(r.isError, true, r.text);
    assert.match(r.text, new RegExp(`${cap} \\(not_ok\\)`));
  } finally {
    Store.prototype.lock = orig;
  }
});

test('P2-11 reverify: a second proof in verify renews the fresh_for clock', async () => {
  const s = await at('verify');
  served(s.dir, 'verify');
  const old = new Date(Date.now() - 89 * 86_400_000).toISOString();
  editState(s.dir, (st) => (st.rules['SHIP-06'] = { status: 'proven', evidence: { kind: 'command', by: 'agent', command: 'restore', exit: 0, lines: ['rows 3'], seq: 1, at: old } }));
  const r = await s.call('evidence_record', { rule: 'SHIP-06', command: 'restore', exit: 0, lines: ['rows 3'] });
  assert.match(r.text, /proven again/, r.text);
  const rec = state(s.dir).rules['SHIP-06'];
  assert.equal(rec.evidence.at, old, 'the first proof is kept');
  assert.equal(ruleStatus(catalog().ruleById.get('SHIP-06'), rec, null, Date.now() + 2 * 86_400_000), 'proven');
});

test('P2-12 http: an explicit URL obeys the probe\'s base restriction (SEC-08 is production only)', async () => {
  const s = await at('deploy');
  served(s.dir, 'deploy');
  const r = await s.call('probe_run', { rule: 'SEC-08', base: `http://127.0.0.1:${PORT}` });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /targets production_url/);
});

test('P2-13 dns: an empty DKIM override neither replaces the pick nor skips the lookup', async () => {
  const s = await at('product');
  const con = readConstitution(s.dir);
  const probe = catalog().ruleById.get('EML-01').proof.probe;
  const records = { 'send.example.test': [['v=spf1 include:amazonses.com ~all']], '_dmarc.example.test': [['v=DMARC1; p=quarantine']] };
  const stub = { resolveTxt: async (n) => (records[n] ? records[n] : Promise.reject(new Error('ENODATA'))), resolveCname: async () => Promise.reject(new Error('ENODATA')) };
  const r = await runDns(probe, con, 'example.test', { dkim_names: [] }, stub);
  assert.equal(r.pass, false, r.lines.join('\n'));
  const email = con.picks.email;
  const noDkim = { ...con, picks: { ...con.picks, email: { ...email, option: { ...email.option, dns: { ...email.option.dns, dkim_names: undefined } } } } };
  await assert.rejects(runDns(probe, noDkim, 'example.test', { dkim_names: [] }, stub), /at least one name/);
});

test('P2-14 mcp: a JSON null request gets an invalid-request error with a null id', async () => {
  const s = server();
  assert.deepEqual(await handle(s.ctx, null), { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } });
  assert.deepEqual(await handle(s.ctx, [1]), { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } });
});
