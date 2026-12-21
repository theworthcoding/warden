// The install subcommand: run twice, one marked block in AGENTS.md and the skills in .agents/skills/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, repo, tempDir } from './helpers.js';

test('install run twice leaves one marked block in AGENTS.md, keeps the developer text, and copies the skills', () => {
  const skills = tempDir();
  mkdirSync(join(skills, 'using-warden'), { recursive: true });
  writeFileSync(join(skills, 'using-warden', 'SKILL.md'), '---\nname: using-warden\n---\nbody');
  const dir = repo();
  writeFileSync(join(dir, 'AGENTS.md'), '# My project\n\nOwn rules here.\n');
  const env = { ...process.env, WARDEN_SKILLS_DIR: skills };
  for (let i = 0; i < 2; i++) {
    const r = spawnSync(process.execPath, [BIN, 'install'], { cwd: dir, encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /"@theworthcoding\/warden@\d+\.\d+\.\d+"/);
  }
  const md = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  assert.equal(md.split('<!-- warden:start -->').length - 1, 1);
  assert.equal(md.split('<!-- warden:end -->').length - 1, 1);
  assert.match(md, /^# My project\n\nOwn rules here\.\n/);
  assert.match(md, /Call Warden's `doctor` tool first/);
  assert.ok(existsSync(join(dir, '.agents', 'skills', 'using-warden', 'SKILL.md')));
});

test('install refuses outside a git repository', () => {
  const r = spawnSync(process.execPath, [BIN, 'install'], { cwd: tempDir(), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a git repository/);
});
