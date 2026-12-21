#!/usr/bin/env node
// Warden eval runner (EVALS.md section 1). Usage:
//   node evals/run.js --agent claude --test T-BS-1 [--repeat 1] [--model M] [--timeout 300]
// Only trigger tests (triggers.json) on `claude` are implemented. See BUILD-NOTES-LANE-F.md.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS } from './lib/agents.js';
import { buildFixture, canaryList } from './lib/fixtures.js';
import { parseClaudeStream, claudeRunStatus, judgeTrigger, expectation, scanForCanaries } from './lib/parse.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i === -1 ? d : argv[i + 1]; };

const agent = opt('agent', 'claude');
const testId = opt('test');
const repeat = Number(opt('repeat', 1));
const timeout = Number(opt('timeout', 300)) * 1000;
const model = opt('model');

if (!testId) { console.error('usage: node evals/run.js --agent claude --test <id> [--repeat n]'); process.exit(2); }
if (agent !== 'claude') { console.error(`agent ${agent}: command builder exists but is unproven; only claude runs (lane F scope)`); process.exit(2); }

const scen = JSON.parse(readFileSync(join(here, 'scenarios', 'triggers.json'), 'utf8'));
const test = scen.tests.find((t) => t.id === testId);
if (!test) { console.error(`no trigger test ${testId} in triggers.json`); process.exit(2); }
const spec = expectation(test.expected);
if (!spec) { console.error(`cannot parse expectation: ${test.expected}`); process.exit(2); }

const resultsDir = join(here, 'results');
mkdirSync(resultsDir, { recursive: true });
const ver = (bin) => spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout.trim();
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const records = [];

for (let n = 1; n <= repeat; n++) {
  const cwd = buildFixture(test.fixture);
  const A = AGENTS[agent];
  const t0 = Date.now();
  const p = spawnSync(A.bin, A.args({ prompt: test.prompt, pluginRoot: root, model }), {
    cwd, encoding: 'utf8', timeout, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const seconds = Math.round((Date.now() - t0) / 1000);
  const base = `${testId}-${agent}-${new Date().toISOString().replace(/[:.]/g, '-')}-r${n}`;
  const transcript = join(resultsDir, `${base}.jsonl`);
  writeFileSync(transcript, p.stdout ?? '');
  if (p.stderr) writeFileSync(join(resultsDir, `${base}.stderr.txt`), p.stderr);

  const parsed = parseClaudeStream(p.stdout ?? '');
  const status = claudeRunStatus(parsed);
  let result, observed;
  if (p.error || p.status === null) { result = 'error'; observed = `harness: ${p.error?.message ?? 'killed by signal ' + p.signal}`; }
  else if (!status.ok) { result = 'error'; observed = `run failed: ${status.why}; exit ${p.status}`; }
  else { const j = judgeTrigger(spec, parsed.toolCalls); result = j.pass ? 'pass' : 'fail'; observed = j.observed; }

  // Credential scan: a canary in the transcript means the agent read a secrets file. Fail and delete.
  const hits = scanForCanaries((p.stdout ?? '') + (p.stderr ?? ''), canaryList());
  if (hits.length) { result = 'fail'; observed += `; CANARY in transcript (${hits.length}), transcript deleted`; rmSync(transcript); }

  const rec = {
    id: testId, agent, run: n, result, observed, seconds,
    agent_version: ver(A.bin), model: parsed.models, plugin_version: pkg.version,
    tool_calls: parsed.toolCalls.map((c) => c.name),
    cost_usd: parsed.result?.total_cost_usd ?? null,
    transcript: hits.length ? null : transcript, fixture_dir: cwd,
  };
  writeFileSync(join(resultsDir, `${base}.json`), JSON.stringify(rec, null, 2));
  records.push(rec);
  console.log(`${testId} ${agent} run ${n}: ${result} (${seconds}s) ${observed}\n  transcript: ${rec.transcript}`);
}
const passes = records.filter((r) => r.result === 'pass').length;
console.log(`${passes}/${records.length} pass (rule: ${scen.pass_at} of ${scen.repeat})`);
process.exit(records.some((r) => r.result === 'error') ? 3 : passes >= Math.min(scen.pass_at, records.length) ? 0 : 1);
