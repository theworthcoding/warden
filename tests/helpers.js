// Shared test helpers: a temporary git repository, tool calls, and fixture state.
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeContext, callTool } from '../src/tools.js';

export const BIN = fileURLToPath(new URL('../bin/warden.js', import.meta.url));

export function tempDir() {
  return mkdtempSync(join(tmpdir(), 'warden-test-'));
}

export function repo() {
  const dir = tempDir();
  spawnSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

// A server context bound to `dir`, with call(name, args) returning { text, isError }.
export function server(dir = repo()) {
  const ctx = makeContext(dir);
  return { dir, ctx, call: (name, args = {}) => callTool(ctx, name, args) };
}

export const readJson = (dir, f) => JSON.parse(readFileSync(join(dir, '.warden', f), 'utf8'));
export const writeJson = (dir, f, v) => {
  mkdirSync(join(dir, '.warden'), { recursive: true });
  writeFileSync(join(dir, '.warden', f), JSON.stringify(v, null, 2));
};
export const state = (dir) => readJson(dir, 'state.json');
export const checkpointStage = (dir) => {
  const s = state(dir);
  return { stage: s.current_stage, served_seq: s.stages[s.current_stage].served_seq };
};
export function editState(dir, fn) {
  const s = state(dir);
  fn(s);
  writeJson(dir, 'state.json', s);
}
export function editLocal(dir, fn) {
  let l;
  try {
    l = readJson(dir, 'local.json');
  } catch {
    l = { capabilities: {}, session: { count: 0 }, nags: {}, grants: [] };
  }
  fn(l);
  writeJson(dir, 'local.json', l);
}

export async function report(s, ids, status = 'ok') {
  return s.call('capability_report', { reports: ids.map((id) => ({ id, status, detail: `${id} checked` })) });
}

// Core capabilities ok and the tier started.
export async function started(s = server()) {
  await report(s, ['git', 'node', 'git_host']);
  const r = await s.call('tier_start', { tier: 'bootstrap', pace: 'step', confirmed: true });
  if (r.isError) throw new Error(r.text);
  return s;
}

// Move the live tier to `stage` through the state file (earlier stages complete).
export function jumpTo(dir, stage) {
  editState(dir, (s) => {
    const stages = Object.keys(s.stages);
    for (const k of stages.slice(0, stages.indexOf(stage))) s.stages[k] = { status: 'complete', served_seq: 1, checkpoint_seq: 2, completed_seq: 3 };
    s.current_stage = stage;
  });
}

export const CONSTITUTION = `# warden.md

## Identity

| Row | Value |
|---|---|
| Product | A test product |
| Sells | subscription |
| Customers | businesses, EU |
| Seller country | DE |
| Data region | eu |
| Budget | 0 plus a domain |
| Stack | Test stack |
| Production branch | main |
| Deploy command | \`railway up\` |
| Production URL | https://app.example.test |
| Local URL | http://localhost:8080 |
| Health path | /health |

## Picks

| Domain | Pick | Kind | Reason | Cost now | First paid step | Exit path | Cost accepted on |
|---|---|---|---|---|---|---|---|
| ship | railway | blessed | default | 0: free plan | Hobby | image | |
| payments | stripe | blessed | row 2 | No monthly fee; a percentage per payment | None | export | 2026-12-22 |
| email | resend | blessed | default | 0: free | paid plan | SMTP | |

## Waivers

| Rule | Level | Reason | Date | Attested | Revisit |
|---|---|---|---|---|---|

## House rules

- Secret paths: private/, vault.txt
`;

export function writeConstitution(dir, md = CONSTITUTION) {
  writeFileSync(join(dir, 'warden.md'), md);
}
