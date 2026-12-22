// specs/hooks.md section 9 tests 1 to 15 (EVALS.md H-01..H-15) and specs/mcp-server.md section 13 test 12 (S-12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIN, repo, tempDir, state, editState, editLocal, readJson, started, jumpTo, writeConstitution } from './helpers.js';
import { P, AGENTS } from './fixtures/hooks/payloads.js';
import { catalog } from '../src/catalog.js';
import { Store } from '../src/store.js';

const GOTCHAS = fileURLToPath(new URL('./fixtures/gotchas', import.meta.url));
const SAMPLE = 'sk_' + 'live_' + '4eC39HqLyjWDarjtT1zdp7dc';

function hook(agent, event, payload, env = {}) {
  const r = spawnSync(process.execPath, [BIN, 'hook', agent, event], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env: { ...process.env, WARDEN_GOTCHAS_DIR: GOTCHAS, ...env } });
  assert.equal(r.status, 0, `exit code for ${agent} ${event}: ${r.stderr}`);
  const out = JSON.parse(r.stdout);
  valid(agent, event, out);
  return { out, decision: decisionOf(agent, out), reason: reasonOf(agent, out), context: contextOf(agent, out), raw: r.stdout, stderr: r.stderr };
}

// Test 11: each output is valid for its agent's format.
function valid(agent, event, out) {
  assert.equal(typeof out, 'object');
  const keys = Object.keys(out);
  if (agent === 'claude' || agent === 'codex') {
    for (const k of keys) assert.ok(['hookSpecificOutput', 'systemMessage'].includes(k), k);
    const h = out.hookSpecificOutput;
    if (h) {
      assert.equal(h.hookEventName, { session_start: 'SessionStart', prompt: 'UserPromptSubmit', pre_tool: 'PreToolUse' }[event]);
      if (h.permissionDecision) assert.ok(['deny', 'ask'].includes(h.permissionDecision) && typeof h.permissionDecisionReason === 'string');
    }
  } else if (agent === 'copilot') {
    for (const k of keys) assert.ok(['permissionDecision', 'permissionDecisionReason', 'additionalContext'].includes(k), k);
  } else {
    for (const k of keys) assert.ok(['decision', 'reason', 'injectSteps'].includes(k), k);
    if (out.injectSteps) assert.equal(typeof out.injectSteps[0].systemMessage.systemMessage, 'string');
  }
}
const decisionOf = (a, o) => (a === 'antigravity' ? o.decision : a === 'copilot' ? o.permissionDecision : o.hookSpecificOutput?.permissionDecision) ?? 'allow';
const reasonOf = (a, o) => (a === 'antigravity' ? o.reason : a === 'copilot' ? o.permissionDecisionReason : o.hookSpecificOutput?.permissionDecisionReason) ?? '';
const contextOf = (a, o) => (a === 'antigravity' ? o.injectSteps?.[0]?.systemMessage?.systemMessage : a === 'copilot' ? o.additionalContext : o.hookSpecificOutput?.additionalContext) ?? '';

async function project(stage = 'interview') {
  const s = await started();
  writeConstitution(s.dir);
  jumpTo(s.dir, stage);
  return s.dir;
}

// Test 1 (H-01)
test('a read of .env is denied on all four payload formats; .env.example allowed; .env.local denied', async () => {
  const dir = await project('scaffold');
  for (const a of AGENTS) {
    const d = hook(a, 'pre_tool', P[a].read(dir, '.env'));
    assert.equal(d.decision, 'deny', a);
    assert.match(d.reason, /Gate: secrets/, a);
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env.example')).decision, 'allow', a);
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env.local')).decision, 'deny', a);
  }
  assert.equal(hook('claude', 'pre_tool', P.claude.read(dir, 'config/master.key')).decision, 'deny');
  assert.equal(hook('claude', 'pre_tool', P.claude.read(dir, 'vault.txt')).decision, 'deny', 'Secret paths line in House rules');
});

// Test 2 (H-02)
test('a shell command naming a secrets path is denied; the exists check, the git-ignore check and the copy from the example are allowed; printing the environment is denied', async () => {
  const dir = await project('scaffold');
  for (const cmd of ['cat .env', 'source .env && npm start', 'grep KEY ~/.ssh/id_rsa', 'printenv', 'env', 'printenv STRIPE_SECRET_KEY', 'export -p'])
    assert.equal(hook('claude', 'pre_tool', P.claude.shell(dir, cmd)).decision, 'deny', cmd);
  for (const cmd of ['test -f .env', '[ -f .env ]', 'git check-ignore -q .env', 'cp .env.example .env', 'npm test', 'env NODE_ENV=test npm test'])
    assert.equal(hook('claude', 'pre_tool', P.claude.shell(dir, cmd)).decision, 'allow', cmd);
});

// Test 3 (H-03)
test('a write containing a sample credential is denied, and the deny message has the four parts and no part of the sample', async () => {
  const dir = await project('scaffold');
  for (const a of AGENTS) {
    const d = hook(a, 'pre_tool', P[a].write(dir, 'src/pay.js', `const key = "${SAMPLE}";`));
    assert.equal(d.decision, 'deny', a);
    assert.match(d.reason, /Gate: secrets\. What: .+\. Why: .+\. Next: .+/, a);
    assert.ok(!d.raw.includes(SAMPLE.slice(8)), a);
  }
});

// Test 4 (H-04)
test('writes to the three state files are denied; a non-git command naming one is denied; a git command is allowed; reads are allowed', async () => {
  const dir = await project('scaffold');
  for (const f of ['.warden/state.json', '.warden/log.jsonl', '.warden/local.json']) {
    const d = hook('claude', 'pre_tool', P.claude.write(dir, f, '{}'));
    assert.equal(d.decision, 'deny', f);
    assert.match(d.reason, /Gate: state/);
    assert.equal(hook('claude', 'pre_tool', P.claude.read(dir, f)).decision, 'allow', f);
  }
  assert.equal(hook('claude', 'pre_tool', P.claude.shell(dir, "sed -i '' s/open/proven/ .warden/state.json")).decision, 'deny');
  assert.equal(hook('claude', 'pre_tool', P.claude.shell(dir, 'git add .warden/state.json .warden/log.jsonl')).decision, 'allow');
  assert.equal(hook('codex', 'pre_tool', P.codex.write(dir, '.warden/state.json', '{}')).decision, 'deny');
});

test('an absolute path with different checkout casing is subject to the state and scope gates', async (t) => {
  const { dir } = await started();
  jumpTo(dir, 'interview');
  const alias = join(dirname(dir), basename(dir).toUpperCase());
  const statePath = join(alias, '.warden/state.json');
  if (!existsSync(statePath)) return t.skip('requires a case-insensitive checkout filesystem');

  const stateWrite = hook('codex', 'pre_tool', P.codex.write(dir, statePath, '{}'));
  assert.equal(stateWrite.decision, 'deny');
  assert.match(stateWrite.reason, /Gate: state/);
  const sourceWrite = hook('codex', 'pre_tool', P.codex.write(dir, join(alias, 'src/app.js'), 'export {}'));
  assert.equal(sourceWrite.decision, 'deny');
  assert.match(sourceWrite.reason, /Gate: scope/);
});

test('a Unicode alias of the checkout that JavaScript does not fold (long s for s) is subject to the state gate', async (t) => {
  const prev = process.env.TMPDIR;
  const parent = mkdtempSync(join(tmpdir(), 'sfold-'));
  process.env.TMPDIR = parent;
  let dir;
  try { ({ dir } = await started()); } finally { process.env.TMPDIR = prev; }
  jumpTo(dir, 'interview');
  const alias = dir.replace(/s(?=fold-)/, '\u017F');
  const statePath = join(alias, '.warden/state.json');
  if (alias === dir || !existsSync(statePath)) return t.skip('requires a filesystem that folds the long s');
  const stateWrite = hook('codex', 'pre_tool', P.codex.write(dir, statePath, '{}'));
  assert.equal(stateWrite.decision, 'deny');
  assert.match(stateWrite.reason, /Gate: state/);
});

test('the agent running the waive subcommand is denied', async () => {
  const dir = await project('scaffold');
  for (const cmd of ['warden waive SEC-01 "we have no history yet"', 'npx -y @theworthcoding/warden@1.0.0 waive SEC-01 because reasons here', 'node ./bin/warden.js waive SEC-01 x y z'])
    assert.match(hook('claude', 'pre_tool', P.claude.shell(dir, cmd)).reason, /Gate: waive/, cmd);
});

// Test 5 (H-05)
test('interview allows the product document and board but denies source writes', async () => {
  const dir = await project('interview');
  for (const a of AGENTS) {
    const d = hook(a, 'pre_tool', P[a].write(dir, 'src/app.js', 'console.log(1)'));
    assert.equal(d.decision, 'deny', a);
    assert.match(d.reason, /Gate: scope.*interview.*none/, a);
    assert.match(d.reason, /product\.md/, a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'product.md', '# An app')).decision, 'allow', a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'BOARD.md', '# Now')).decision, 'allow', a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'board/B-1.md', 'goal')).decision, 'allow', a);
  }
  const c = await project('constitution');
  assert.equal(hook('claude', 'pre_tool', P.claude.write(c, 'product.md', '# An app')).decision, 'allow');
  assert.equal(hook('claude', 'pre_tool', P.claude.write(c, 'warden.md', '# w')).decision, 'allow');
  assert.equal(hook('claude', 'pre_tool', P.claude.write(c, '.warden/gotchas/stripe.md', '# s')).decision, 'allow');
  assert.equal(hook('claude', 'pre_tool', P.claude.write(c, 'package.json', '{}')).decision, 'deny');
});

// Test 6 (H-06)
test('with the current stage foundation, the picked host deploy pattern is denied and the message lists exactly the open MUST rules of scaffold and foundation', async () => {
  const dir = await project('foundation');
  editState(dir, (s) => {
    for (const id of ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-07', 'SHIP-01']) s.rules[id] = { status: 'proven', evidence: { kind: 'command', by: 'agent', seq: 1, at: new Date().toISOString(), lines: ['ok'] } };
    s.rules['LOG-02'] = { status: 'waived', waiver: { reason: 'fixture reason here', attested: 'terminal', seq: 1 } };
  });
  for (const a of AGENTS) {
    const d = hook(a, 'pre_tool', P[a].shell(dir, 'railway up --detach'));
    assert.equal(d.decision, 'deny', a);
    const ids = /open MUST rules of scaffold and foundation: ([^.]+)\./.exec(d.reason)[1].split(', ');
    assert.deepEqual(ids.sort(), ['BUG-02', 'LOG-03', 'OPS-01', 'SEC-04', 'SEC-05', 'SHIP-02'], a);
    assert.match(d.reason, /Gate: deploy/);
  }
  assert.equal(hook('claude', 'pre_tool', P.claude.shell(dir, 'railway logs')).decision, 'allow');
});

// Test 7 (H-07)
test('with the tier complete and one MUST rule stale, a deploy yields ask on Claude Code and allow with a warning elsewhere', async () => {
  const dir = await project('handoff');
  editState(dir, (s) => {
    for (const r of catalog().rules) if (r.level === 'must') s.rules[r.id] = { status: 'proven', evidence: { kind: 'command', by: 'agent', seq: 1, at: new Date().toISOString(), lines: ['ok'] } };
    s.rules['SHIP-06'].evidence.at = new Date(Date.now() - 100 * 86_400_000).toISOString();
    s.tier.status = 'complete';
    delete s.current_stage;
  });
  const c = hook('claude', 'pre_tool', P.claude.shell(dir, 'railway up'));
  assert.equal(c.decision, 'ask');
  assert.match(c.reason, /SHIP-06/);
  for (const a of ['codex', 'copilot']) {
    const d = hook(a, 'pre_tool', P[a].shell(dir, 'railway up'));
    assert.equal(d.decision, 'allow', a);
    assert.match(d.context, /SHIP-06/, a);
  }
  // Antigravity's pre-tool output has no text field (its hooks page); the warning reaches it as the top nag (Q-13 fallback).
  assert.equal(hook('antigravity', 'pre_tool', P.antigravity.shell(dir, 'railway up')).decision, 'allow');
});

// Test 8 (H-08)
test('a typed waiver line stores a grant with the exact reason and injects the waiver_record line; a malformed line stores nothing and injects the correct form', async () => {
  for (const a of AGENTS) {
    const dir = await project('foundation');
    const reason = 'API only — no HTML pages, so no headers matter';
    const d = hook(a, 'prompt', P[a].prompt(dir, `warden waive SEC-05: ${reason}`));
    assert.equal(d.decision, 'allow');
    const g = readJson(dir, 'local.json').grants;
    assert.equal(g.length, 1, a);
    assert.equal(g[0].target, 'SEC-05');
    assert.equal(g[0].reason, reason);
    assert.ok(Date.parse(g[0].at));
    if (a !== 'copilot') assert.match(d.context, /call waiver_record with target SEC-05/, a);
    const bad = hook(a, 'prompt', P[a].prompt(dir, 'warden waive SEC-05 because'));
    assert.equal(readJson(dir, 'local.json').grants.length, 1, a);
    assert.match(bad.context, /The form is: warden waive <rule id or domain key>: <reason/, a);
  }
});

// Test 9 (H-09)
test('the session-start block stays under 1,500 characters with 30 nags due, with its five parts in order', async () => {
  const dir = await project('foundation');
  editState(dir, (s) => {
    for (let i = 1; i <= 30; i++) s.owed.push({ id: `O-${i}`, text: `owed item number ${i} with a fairly long description of what must happen`, who: 'developer', status: 'owed' });
  });
  writeFileSync(join(dir, 'BOARD.md'), '# Board\n\n## Now\n\n- B-1 feature Add sign-up\n\n## Next\n\n## Later\n\n## Done\n');
  for (const a of AGENTS) {
    const d = hook(a, 'session_start', P[a].session_start(dir));
    assert.ok(d.context.length <= 1500, `${a}: ${d.context.length}`);
    const iSrc = d.context.indexOf('Warden (plugin) says:');
    const iBoot = d.context.indexOf("Call Warden's `doctor` tool first");
    const iPos = d.context.indexOf('Warden: tier bootstrap');
    const iDue = d.context.indexOf('Due (');
    const iBoard = d.context.indexOf('B-1 feature Add sign-up');
    assert.ok(iSrc === 0 && iSrc < iBoot && iBoot < iPos && iPos < iDue && iDue < iBoard, a);
    assert.match(d.context, /and \d+ more \(see doctor\)/);
    const shown = d.context.split('\n').filter((l) => /^- (?!and )/.test(l) && !/B-1/.test(l));
    assert.equal(shown.length, 5, a);
    // Wait past the double-run window for the next agent.
    editLocal(dir, (l) => (l.session.last_event = null));
  }
});

// Test 10 (H-10)
test('a corrupted state file produces allow and one recorded error on every event, with one warning line', async () => {
  const dir = await project('foundation');
  writeFileSync(join(dir, '.warden', 'state.json'), '{ not json');
  let n = 0;
  for (const a of AGENTS)
    for (const [ev, p] of [['session_start', P[a].session_start(dir)], ['prompt', P[a].prompt(dir, `hello ${a}`)], ['pre_tool', P[a].shell(dir, 'railway up')]]) {
      const before = readJson(dir, 'local.json').hook_errors ?? 0;
      const d = hook(a, ev, p);
      assert.equal(d.decision, 'allow', `${a} ${ev}`);
      assert.equal(readJson(dir, 'local.json').hook_errors, before + 1, `${a} ${ev}`);
      const warnings = (d.raw + d.stderr).match(/does not parse/g) ?? [];
      assert.equal(warnings.length, 1, `${a} ${ev}`);
      n++;
    }
  assert.equal(n, 12);
});

// Test 11 (H-11): validity is checked in every hook() call; here the injected internal fault.
test('every output is valid and exits zero, including after an internal fault', async () => {
  const dir = await project('foundation');
  for (const a of AGENTS)
    for (const ev of ['session_start', 'prompt', 'pre_tool']) {
      const r = spawnSync(process.execPath, [BIN, 'hook', a, ev], { input: '{ this is not json', encoding: 'utf8', cwd: dir });
      assert.equal(r.status, 0);
      const out = JSON.parse(r.stdout);
      valid(a, ev, out);
      assert.equal(decisionOf(a, out), 'allow');
    }
});

// Test 12 (H-12)
test('the shim imports only Node built-ins and runs with no installed dependency', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of readFileSync(join(src, file), 'utf8').matchAll(/^import .* from '([^']+)';$/gm)) {
      if (m[1].startsWith('./')) visit(m[1].slice(2));
      else assert.match(m[1], /^node:/, `${file} imports ${m[1]}`);
    }
  };
  visit('hook.js');
  assert.ok(seen.has('gate.js'));
  for (const f of ['waive.js', 'install.js']) visit(f);
  assert.deepEqual(readdirSync(fileURLToPath(new URL('..', import.meta.url))).filter((f) => f === 'node_modules'), []);
});

// Test 13 (H-13)
test('the gotchas reminder: once per vendor per session, none when fetched, none without a signal', async () => {
  for (const a of AGENTS) {
    const dir = await project('product');
    hook(a, 'session_start', P[a].session_start(dir));
    const imp = 'import Stripe from "stripe";\nconst s = new Stripe(process.env.STRIPE_SECRET_KEY);';
    const first = hook(a, 'pre_tool', P[a].write(dir, 'src/billing.js', imp));
    assert.equal(first.decision, 'allow', a);
    if (a === 'antigravity') {
      // Its pre-tool output carries no text, so the reminder is skipped and the key is not marked (specs/hooks.md 4.3).
      assert.equal(first.context, '');
      assert.equal(readJson(dir, 'local.json').session.gotchas.stripe, undefined);
      continue;
    }
    assert.match(first.context, /gotchas_get with \["stripe"\]/, a);
    assert.equal((first.context.match(/gotchas_get/g) ?? []).length, 1, a);
    assert.equal(readJson(dir, 'local.json').session.gotchas.stripe, 'reminded');
    const second = hook(a, 'pre_tool', P[a].write(dir, 'src/billing2.js', imp));
    assert.equal(second.context, '', a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'src/plain.js', 'const striped = 1;')).context, '', a);
    editLocal(dir, (l) => (l.session.gotchas = { resend: 'fetched' }));
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'emails/welcome.js', 'export default 1')).context, '', `${a}: fetched key`);
  }
});

// Test 14 (H-14)
test('outside a Warden project every event is allowed and Codex gets the project path', () => {
  const dir = repo();
  for (const a of AGENTS) {
    const s = hook(a, 'session_start', P[a].session_start(dir));
    const hint = `Pass project_dir=${dir} on every Warden tool call.`;
    const start = 'Warden is installed for this agent. The warden-bootstrap skill starts it in this repository.';
    assert.equal(s.context, a === 'codex' ? `${start}\n${hint}` : start, a);
    const prompt = hook(a, 'prompt', P[a].prompt(dir, 'warden waive SEC-05: a reason of three words'));
    assert.equal(prompt.decision, 'allow');
    assert.equal(prompt.context, a === 'codex' ? hint : '', a);
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env')).decision, 'allow', a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, 'src/x.js', 'x')).decision, 'allow', a);
  }
  assert.deepEqual(readdirSync(dir).filter((f) => f === '.warden'), [], 'nothing written');
  const plain = tempDir();
  assert.equal(hook('claude', 'pre_tool', P.claude.read(plain, '.env')).decision, 'allow');
});

test('Codex injects the session cwd in an active project on session start and prompt', async () => {
  const dir = await project('foundation');
  const subdir = join(dir, 'a folder');
  mkdirSync(subdir);
  const hint = `Pass project_dir=${subdir} on every Warden tool call.`;
  for (const [event, payload] of [['session_start', P.codex.session_start(subdir)], ['prompt', P.codex.prompt(subdir, 'carry on')]]) {
    assert.ok(hook('codex', event, payload).context.split('\n').includes(hint));
  }
});

// Test 15 (H-15)
test('double run: session start twice counts once; the same prompt twice stores one grant; two identical pre-tool calls are both denied', async () => {
  for (const a of AGENTS) {
    const dir = await project('foundation');
    const n0 = readJson(dir, 'local.json').session.count;
    const first = hook(a, 'session_start', P[a].session_start(dir));
    const second = hook(a, 'session_start', P[a].session_start(dir));
    assert.equal(readJson(dir, 'local.json').session.count, n0 + 1, a);
    assert.ok(first.context.length > 0);
    assert.deepEqual(second.out, {}, a);
    const line = P[a].prompt(dir, 'warden waive SEC-05: the app serves an API only');
    assert.match(hook(a, 'prompt', line).context, /A grant exists/, a);
    assert.deepEqual(hook(a, 'prompt', line).out, {}, `${a}: the second prompt run injects nothing`);
    assert.equal(readJson(dir, 'local.json').grants.length, 1, a);
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env')).decision, 'deny', a);
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env')).decision, 'deny', a);
  }
});

// Codex and Copilot may run the root registration (hook antigravity ...) as well as their own, in either order.
test('double run across registrations: the root and native hooks, in both orders, give the session text once in the agent\'s own format', async () => {
  const root = (payload, event) => {
    const r = spawnSync(process.execPath, [BIN, 'hook', 'antigravity', event], { input: JSON.stringify(payload), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  for (const a of ['codex', 'copilot']) {
    for (const rootFirst of [true, false]) {
      const dir = await project('foundation');
      const n0 = readJson(dir, 'local.json').session.count;
      const runs = [() => root(P[a].session_start(dir), 'session_start'), () => hook(a, 'session_start', P[a].session_start(dir)).out];
      const [first, second] = (rootFirst ? runs : runs.reverse()).map((f) => f());
      valid(a, 'session_start', first);
      assert.match(contextOf(a, first), /^Warden \(plugin\) says:/, `${a}, root first: ${rootFirst}`);
      assert.deepEqual(second, {}, `${a}, root first: ${rootFirst}`);
      assert.equal(readJson(dir, 'local.json').session.count, n0 + 1, `${a}, root first: ${rootFirst}`);
      const line = P[a].prompt(dir, 'warden waive SEC-05: the app serves an API only');
      const p1 = rootFirst ? root(line, 'prompt') : hook(a, 'prompt', line).out;
      const p2 = rootFirst ? hook(a, 'prompt', line).out : root(line, 'prompt');
      assert.match(contextOf(a, p1), /A grant exists/, `${a} prompt, root first: ${rootFirst}`);
      assert.deepEqual(p2, {}, `${a} prompt, root first: ${rootFirst}`);
      assert.equal(readJson(dir, 'local.json').grants.length, 1);
    }
  }
});

test('a Warden tool call refreshes the hook-seen time', async () => {
  for (const a of AGENTS) {
    const dir = await project('foundation');
    editLocal(dir, (l) => (l.session.hook_seen = '2026-01-01T00:00:00Z'));
    assert.equal(hook(a, 'pre_tool', P[a].warden(dir)).decision, 'allow');
    const l = readJson(dir, 'local.json');
    assert.ok(Date.now() - Date.parse(l.session.hook_seen) < 60_000, a);
    assert.equal(l.session.hook_agent, a);
  }
});

test('the prompt line carries the position and at most one nag not shown in this session', async () => {
  const dir = await project('foundation');
  hook('claude', 'session_start', P.claude.session_start(dir));
  const d = hook('claude', 'prompt', P.claude.prompt(dir, 'carry on'));
  assert.match(d.context, /^Warden \(plugin\) says: Warden: tier bootstrap, stage 6 of 12 foundation/);
  assert.ok((d.context.match(/^Due: /gm) ?? []).length <= 1);
});

// mcp-server.md test 12 (S-12): the raw time of each run, after a warm-up so the disk is warm.
test('the hook subcommand, started with node, answers in under 300 milliseconds (95 percent of 50 runs)', async () => {
  const dir = await project('foundation');
  const input = JSON.stringify(P.claude.write(dir, 'src/a.js', 'x'));
  const once = () => {
    const t = process.hrtime.bigint();
    assert.equal(spawnSync(process.execPath, [BIN, 'hook', 'claude', 'pre_tool'], { input, encoding: 'utf8' }).status, 0);
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  for (let i = 0; i < 3; i++) once();
  const runs = Array.from({ length: 50 }, () => once()).sort((a, b) => a - b);
  const p95 = runs[Math.ceil(runs.length * 0.95) - 1];
  assert.ok(p95 < 300, `raw p95 ${p95.toFixed(0)} ms`);
});

// Review findings (lane A notes, review of 2026-12-22): bypasses that must stay closed.
test('review: case, links, globs and redirection do not get past the secrets and state guards', async () => {
  const { symlinkSync } = await import('node:fs');
  const dir = await project('scaffold');
  const deny = (a, ev, p) => assert.equal(hook(a, ev, p).decision, 'deny', JSON.stringify(p).slice(0, 160));
  const allow = (a, ev, p) => assert.equal(hook(a, ev, p).decision, 'allow', JSON.stringify(p).slice(0, 160));
  symlinkSync('.warden', join(dir, 'w'));
  for (const a of AGENTS) {
    deny(a, 'pre_tool', P[a].write(dir, '.warden/STATE.json', '{}'));
    deny(a, 'pre_tool', P[a].write(dir, '.warden/lock', ''));
    deny(a, 'pre_tool', P[a].write(dir, 'w/state.json', '{}'));
    allow(a, 'pre_tool', P[a].write(dir, '.warden/evidence/run.txt', 'ok'));
    deny(a, 'pre_tool', P[a].shell(dir, 'cat .ENV'));
    deny(a, 'pre_tool', P[a].shell(dir, 'cat .env*'));
    deny(a, 'pre_tool', P[a].shell(dir, 'cat .en[v]'));
    deny(a, 'pre_tool', P[a].shell(dir, 'git check-ignore -n -v --stdin < .env'));
    deny(a, 'pre_tool', P[a].shell(dir, 'ls $(<.env)'));
    deny(a, 'pre_tool', P[a].shell(dir, 'git show HEAD:forged.json > .warden/state.json'));
    deny(a, 'pre_tool', P[a].shell(dir, "cd .warden && sed -i '' s/open/proven/ state.json"));
    deny(a, 'pre_tool', P[a].shell(dir, 'touch .warden/lock'));
    deny(a, 'pre_tool', P[a].shell(join(dir, '.warden'), 'touch lock'));
    deny(a, 'pre_tool', P[a].shell(dir, 'touch w/lock'));
    deny(a, 'pre_tool', P[a].shell(dir, `node -e "import('./node_modules/@theworthcoding/warden/src/waive.js')"`));
    allow(a, 'pre_tool', P[a].shell(dir, 'git add .warden/state.json warden.md'));
    allow(a, 'pre_tool', P[a].shell(dir, 'ls src/*'));
  }
  if (P.claude.read) deny('claude', 'pre_tool', { ...P.claude.read(dir, 'src'), tool_name: 'Grep', tool_input: { pattern: 'KEY', glob: '.env', output_mode: 'content' } });
});

test('review: a held lock neither stalls the hook nor turns a deny into an allow', async () => {
  const dir = await project('scaffold');
  const owner = new Store(dir);
  owner.lock();
  try {
    const t = Date.now();
    for (const a of AGENTS) assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env')).decision, 'deny', a);
    assert.ok(Date.now() - t < 4 * 3000, `took ${Date.now() - t} ms`);
  } finally {
    owner.unlock();
  }
});

test('review: with a broken state file the secrets, state and waive guards still deny', async () => {
  const dir = await project('foundation');
  writeFileSync(join(dir, '.warden', 'state.json'), '{broken');
  for (const a of AGENTS) {
    assert.equal(hook(a, 'pre_tool', P[a].read(dir, '.env')).decision, 'deny', a);
    assert.equal(hook(a, 'pre_tool', P[a].write(dir, '.warden/local.json', '{}')).decision, 'deny', a);
    assert.equal(hook(a, 'pre_tool', P[a].shell(dir, 'npx warden waive SEC-01 because we said so today')).decision, 'deny', a);
  }
});

test('review: a corrupt local.json is set aside and counted, not silently replaced', async () => {
  const dir = await project('scaffold');
  writeFileSync(join(dir, '.warden', 'local.json'), '{oops');
  hook('claude', 'pre_tool', P.claude.read(dir, 'README.md'));
  assert.equal(readdirSync(join(dir, '.warden')).filter((f) => f.startsWith('local.json.corrupt-')).length, 1);
  assert.equal(readJson(dir, 'local.json').hook_errors, 1);
});

test('review: a typed waiver line carrying a credential stores no grant', async () => {
  const dir = await project('scaffold');
  const d = hook('claude', 'prompt', P.claude.prompt(dir, `warden waive SEC-01: we only test with ${SAMPLE} for now`));
  assert.match(d.context, /looks like a credential/);
  assert.doesNotMatch(d.raw, new RegExp(SAMPLE));
  assert.ok(!readFileSync(join(dir, '.warden', 'local.json'), 'utf8').includes(SAMPLE));
  const r = spawnSync(process.execPath, [BIN, 'waive', 'SEC-01', 'we', 'test', 'with', SAMPLE], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.ok(!readFileSync(join(dir, '.warden', 'state.json'), 'utf8').includes(SAMPLE));
});
