import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/warden.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', input: '' });

test('an unknown subcommand prints the four names and fails', () => {
  const r = run('nope');
  assert.equal(r.status, 2);
  for (const name of ['mcp', 'hook', 'waive', 'install']) assert.match(r.stderr, new RegExp(`\\b${name}\\b`));
});

test('each subcommand dispatches to its module', () => {
  for (const name of ['mcp', 'waive', 'install']) {
    const r = run(name);
    assert.doesNotMatch(r.stderr, /Unknown subcommand/, name);
  }
  assert.equal(run('hook').status, 0, 'the hook allows until it is built');
});
