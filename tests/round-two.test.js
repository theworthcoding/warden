import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdirSync, readdirSync, readFileSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { catalog } from '../src/catalog.js';
import { credentialClass } from '../src/gate.js';
import { Store, StateError, LockBusyError } from '../src/store.js';
import { BIN, CONSTITUTION, editLocal, jumpTo, report, server, started, state, tempDir, writeConstitution } from './helpers.js';
import { P } from './fixtures/hooks/payloads.js';

const old = (Date.now() - 60_000) / 1000;
const waiver = { target: 'SEC-09', reason: 'there are no forms in this app' };
const files = ['.warden/state.json', '.warden/local.json', '.warden/log.jsonl', 'warden.md'];
const snapshot = (dir) => files.map((path) => readFileSync(join(dir, path), 'utf8'));
const hook = (payload, timeout = 4000) => {
  const r = spawnSync(process.execPath, [BIN, 'hook', 'claude', 'pre_tool'], {
    input: JSON.stringify(payload), encoding: 'utf8', timeout,
  });
  assert.equal(r.status, 0, r.stderr ?? String(r.error));
  return JSON.parse(r.stdout).hookSpecificOutput;
};

async function project(stage = 'foundation') {
  const s = await started();
  writeConstitution(s.dir);
  jumpTo(s.dir, stage);
  await report(s, catalog().capabilities.map((c) => c.id));
  return s;
}

test('a regular file at the lock path is left intact', () => {
  const store = new Store(tempDir());
  const dead = spawnSync(process.execPath, ['-e', '']);
  assert.equal(dead.status, 0);
  const contents = `${dead.pid}.dead`;
  mkdirSync(store.dir);
  writeFileSync(store.lockPath, contents);
  utimesSync(store.lockPath, old, old);
  assert.throws(() => store.lock({ waitMs: 0 }), LockBusyError);
  assert.equal(readFileSync(store.lockPath, 'utf8'), contents);
});

test('round 2 lock: an old lock with a live owner cannot be taken over', () => {
  const dir = tempDir();
  const owner = new Store(dir);
  owner.lock();
  try {
    const marker = join(owner.lockPath, owner.token);
    utimesSync(marker, old, old);
    assert.throws(() => new Store(dir).lock({ waitMs: 30 }), StateError);
    assert.ok(fs.existsSync(owner.lockPath));
  } finally {
    owner.unlock();
  }
});

test('round 2 lock: a stale waiter and mismatched unlock leave an intervening owner intact', () => {
  const dir = tempDir();
  const waiter = new Store(dir);
  const owner = new Store(dir);
  const dead = spawnSync(process.execPath, ['-e', '']);
  assert.equal(dead.status, 0);
  const token = `${dead.pid}.dead`;
  const marker = join(waiter.lockPath, token);
  mkdirSync(waiter.lockPath, { recursive: true });
  writeFileSync(marker, '');
  utimesSync(marker, old, old);
  const unlink = fs.unlinkSync;
  let raced = false;
  fs.unlinkSync = (path) => {
    if (!raced && path === marker) {
      raced = true;
      owner.lock();
    }
    return unlink(path);
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => waiter.lock({ waitMs: 50 }), StateError);
    assert.equal(raced, true);
    waiter.token = token;
    waiter.unlock();
    assert.deepEqual(readdirSync(owner.lockPath), [owner.token]);
  } finally {
    fs.unlinkSync = unlink;
    syncBuiltinESMExports();
    owner.unlock();
  }
});

test('round 2 waiver: a failed log or constitution write restores all four files', async () => {
  for (const path of files.slice(2)) {
    const s = await project();
    editLocal(s.dir, (l) => l.grants.push({ ...waiver, at: new Date().toISOString() }));
    const before = snapshot(s.dir);
    const destination = join(s.dir, path);
    const { appendFileSync, writeFileSync, renameSync } = fs;
    const reject = (p) => {
      if (p === destination) throw new Error('injected write failure');
    };
    fs.appendFileSync = (p, ...args) => { reject(p); return appendFileSync(p, ...args); };
    fs.writeFileSync = (p, ...args) => { reject(p); return writeFileSync(p, ...args); };
    fs.renameSync = (from, to) => { reject(to); return renameSync(from, to); };
    syncBuiltinESMExports();
    try {
      await assert.rejects(s.call('waiver_record', waiver), /injected write failure/);
    } finally {
      Object.assign(fs, { appendFileSync, writeFileSync, renameSync });
      syncBuiltinESMExports();
    }
    assert.deepEqual(snapshot(s.dir), before);
  }
});

test('round 2 waiver: crash recovery restores all four files and can restart mid-recovery', async () => {
  const worker = `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { join } from 'node:path';
    import { makeContext, callTool } from ${JSON.stringify(new URL('../src/tools.js', import.meta.url).href)};
    const [dir, path, tool] = process.argv.slice(1);
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      rename(from, to);
      if (to === join(dir, path)) process.kill(process.pid, 'SIGKILL');
    };
    syncBuiltinESMExports();
    await callTool(makeContext(dir), tool, tool === 'waiver_record' ? ${JSON.stringify(waiver)} : {});
  `;
  for (const path of files) {
    const s = await project();
    editLocal(s.dir, (l) => l.grants.push({ ...waiver, at: new Date().toISOString() }));
    const before = snapshot(s.dir);
    const crash = (destination, tool) => {
      const r = spawnSync(process.execPath, ['--input-type=module', '-e', worker, s.dir, destination, tool], { encoding: 'utf8', timeout: 4000 });
      assert.equal(r.signal, 'SIGKILL', r.stderr);
      const lock = join(s.dir, '.warden/lock');
      const [marker] = readdirSync(lock);
      utimesSync(join(lock, marker), old, old);
    };
    crash(path, 'waiver_record');
    if (path === 'warden.md') crash(files[0], 'state');
    assert.equal((await s.call('state')).isError, false);
    const restored = snapshot(s.dir);
    assert.deepEqual(restored, before);
    await s.call('state');
    assert.deepEqual(snapshot(s.dir), restored);
  }
});

test('round 2 checkpoint: a re-serve refuses a delayed checkpoint for the same stage', async () => {
  const s = await project();
  const first = await s.call('stage_next');
  const other = server(s.dir);
  const second = await other.call('stage_next');
  const seq = (r) => Number(r.text.match(/^Serve sequence \(served_seq\): (\d+)\.$/m)?.[1]);
  const args = { stage: 'foundation', summary: 'foundation proof', lines: ['ok'] };
  const stale = await s.call('checkpoint_record', { ...args, served_seq: seq(first) });
  assert.equal(stale.isError, true, stale.text);
  assert.match(stale.text, /older serve/);
  assert.equal(state(s.dir).stages.foundation.checkpoint_seq, undefined);
  const missing = await s.call('checkpoint_record', args);
  assert.match(missing.text, /Missing input: served_seq/);
  assert.ok(seq(second) > seq(first));
  const fresh = await other.call('checkpoint_record', { ...args, served_seq: seq(second) });
  assert.equal(fresh.isError, false, fresh.text);
});

test('round 2 evidence: a linked evidence directory cannot move the base outside the repo', async () => {
  const s = await project();
  await s.call('stage_next');
  const outside = tempDir();
  writeFileSync(join(outside, 'proof.log'), 'test output');
  symlinkSync(outside, join(s.dir, '.warden/evidence'));
  const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: ['ok'], log: '.warden/evidence/proof.log' });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /outside the repository/);
});

test('round 2 evidence: direct and linked evidence references obey the secrets list', async () => {
  const s = await project();
  writeConstitution(s.dir, CONSTITUTION + '\n## House rules\n\nSecret paths: .warden/evidence/private.log\n');
  await s.call('stage_next');
  const base = join(s.dir, '.warden/evidence');
  mkdirSync(base);
  writeFileSync(join(base, '.env'), 'fixture');
  writeFileSync(join(base, 'private.log'), 'fixture');
  symlinkSync('.env', join(base, 'proof.log'));
  for (const name of ['.env', 'proof.log', 'private.log']) {
    const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: ['ok'], log: `.warden/evidence/${name}` });
    assert.equal(r.isError, true, r.text);
    assert.match(r.text, /secrets list/);
  }
});

test('the secrets gate denies a direct read of a key filename containing brackets', async () => {
  const s = await project();
  writeFileSync(join(s.dir, 'server[old].pem'), 'fixture');
  const d = hook(P.claude.read(s.dir, 'server[old].pem'));
  assert.equal(d?.permissionDecision, 'deny');
  assert.match(d.permissionDecisionReason, /Gate: secrets/);
});

test('evidence recording rejects a key filename containing brackets', async () => {
  const s = await project();
  await s.call('stage_next');
  const log = '.warden/evidence/server[old].pem';
  mkdirSync(join(s.dir, '.warden/evidence'));
  writeFileSync(join(s.dir, log), 'fixture');
  const r = await s.call('evidence_record', { rule: 'LOG-02', command: 'npm test', exit: 0, lines: ['ok'], log });
  assert.equal(r.isError, true, r.text);
  assert.match(r.text, /secrets list/);
});

test('round 2 hook: busy locks preserve secrets, state, scope and deploy denials within the adapter timeout', async () => {
  const s = await project('interview');
  const owner = new Store(s.dir);
  owner.lock();
  try {
    for (const [payload, gate] of [
      [P.claude.read(s.dir, '.env'), 'secrets'],
      [P.claude.write(s.dir, '.warden/state.json', '{}'), 'state'],
      [P.claude.write(s.dir, 'src/index.js', 'export {}'), 'scope'],
      [P.claude.shell(s.dir, 'railway up'), 'deploy'],
    ]) {
      const d = hook(payload, gate === 'secrets' || gate === 'state' ? 1200 : 4000);
      assert.equal(d?.permissionDecision, 'deny');
      assert.match(d.permissionDecisionReason, new RegExp(`Gate: ${gate}`));
    }
  } finally {
    owner.unlock();
  }
});

test('round 2 scanner: an ordinary password-help URL is allowed', () => {
  assert.equal(credentialClass('password: "https://docs.example.test/v2/reset"'), null);
});

test('round 2 scanner: a punctuation-led quoted password with spaces is caught', () => {
  assert.equal(credentialClass('password: "!Synthetic phrase words 2026"'), 'secret assignment');
});

test('round 2 hook: symlinked state cannot bypass the secrets gate', async () => {
  const s = await project();
  const path = join(s.dir, '.warden/state.json');
  const target = join(tempDir(), 'state.json');
  writeFileSync(target, readFileSync(path));
  unlinkSync(path);
  symlinkSync(target, path);
  const d = hook(P.claude.read(s.dir, '.env'));
  assert.equal(d?.permissionDecision, 'deny');
  assert.match(d.permissionDecisionReason, /Gate: secrets/);
});
