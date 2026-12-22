import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { BIN, readJson, report, server, tempDir } from './helpers.js';

test('a server started in a blank folder serves the repository once git init runs, without a restart', async () => {
  const dir = tempDir();
  const s = server(dir);
  const before = await s.call('tier_start', { tier: 'bootstrap', pace: 'step' });
  assert.match(JSON.stringify(before), /not a git repository/);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const after = await s.call('doctor');
  assert.doesNotMatch(JSON.stringify(after), /not a git repository/);
});

test('doctor waits for hook liveness when the store is created during the first session', async (t) => {
  const dir = tempDir();
  const s = server(dir);
  const hook = (event) => execFileSync(process.execPath, [BIN, 'hook', 'claude', event], {
    cwd: dir, input: JSON.stringify({ cwd: dir, session_id: 'first-session' }),
  });
  hook('session_start');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const checkDoctor = async (session = s) => {
    const result = await session.call('doctor');
    assert.equal(result.isError, false, result.text);
    assert.doesNotMatch(result.text, /hook shim.*(?:never run|not run)|No hook runs have been recorded/i);
  };
  await checkDoctor();
  await report(s, ['git', 'node', 'git_host']);
  await checkDoctor();
  const start = await s.call('tier_start', { tier: 'bootstrap', pace: 'step', confirmed: true });
  assert.equal(start.isError, false, start.text);
  await checkDoctor();
  await checkDoctor(server(dir));
  assert.equal(readJson(dir, 'local.json').session.hook_seen, undefined);

  // An older store without a hook record can still be diagnosed from a later session.
  const future = Date.now() + 3 * 60_000;
  const clock = t.mock.method(Date, 'now', () => future);
  await checkDoctor();
  assert.match((await server(dir).call('doctor')).text, /No hook runs have been recorded/);
  clock.mock.restore();

  hook('prompt');
  assert.ok(readJson(dir, 'local.json').session.hook_seen);
  await checkDoctor();
});
