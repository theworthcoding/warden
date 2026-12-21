import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { tempDir, server } from './helpers.js';

test('a server started in a blank folder serves the repository once git init runs, without a restart', async () => {
  const dir = tempDir();
  const s = server(dir);
  const before = await s.call('tier_start', { tier: 'bootstrap', pace: 'step' });
  assert.match(JSON.stringify(before), /not a git repository/);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const after = await s.call('doctor');
  assert.doesNotMatch(JSON.stringify(after), /not a git repository/);
});
