// Content tests: phase 5 (skills, domain files, references, gotchas sheets) and phase 6 (agents, briefs, commands).
// None needs the server or an agent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { block } from '../src/install.js';
import { server, writeJson } from './helpers.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const list = (p) => readdirSync(new URL(p, root));
const json = (p) => JSON.parse(read(p));
const words = (s) => s.split(/\s+/).filter(Boolean).length;

const SKILLS = ['using-warden', 'warden-bootstrap', 'warden-stage', 'warden-prove', 'warden-doctor', 'warden-waive', 'warden-adapt', 'warden-board', 'warden-baseline'];
const AGENTS = ['warden-ceo', 'warden-cto', 'warden-security', 'warden-seo', 'warden-support', 'warden-researcher', 'warden-verifier'];
const ROLES = ['warden-ceo', 'warden-cto', 'warden-security', 'warden-seo', 'warden-support'];
const COMMANDS = {
  start: 'warden-bootstrap',
  'warden-bootstrap': 'warden-bootstrap',
  'warden-doctor': 'warden-doctor',
  'warden-waive': 'warden-waive',
  'warden-board': 'warden-board',
};

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, 'file has frontmatter');
  const fields = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    fields[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { fields, body: m[2] };
}
const lastLine = (s) => s.trim().split('\n').pop();

// ---- phase 5: skills ----

test('nine skills exist', () => {
  for (const s of SKILLS) assert.ok(existsSync(new URL(`skills/${s}/SKILL.md`, root)), s);
});

test('skill frontmatter holds only name and description; description starts "Use when" and stays under 1,024 characters', () => {
  for (const s of SKILLS) {
    const { fields } = frontmatter(read(`skills/${s}/SKILL.md`));
    assert.deepEqual(Object.keys(fields).sort(), ['description', 'name'], s);
    assert.equal(fields.name, s);
    assert.match(fields.description, /^Use when/, s);
    assert.ok(fields.description.length < 1024, s);
  }
});

test('word limits: using-warden under 400, every other skill under 900', () => {
  for (const s of SKILLS) {
    const n = words(frontmatter(read(`skills/${s}/SKILL.md`)).body);
    assert.ok(n < (s === 'using-warden' ? 400 : 900), `${s} has ${n} words`);
  }
});

test('each skill ends with its terminal state and next skill', () => {
  for (const s of SKILLS) {
    const last = lastLine(read(`skills/${s}/SKILL.md`));
    assert.match(last, /^Terminal state:/, s);
    assert.match(last, /Next:|next `/, s);
    assert.match(last, /`warden-[a-z]+`/, s);
  }
});

test('skills hold no code blocks', () => {
  for (const s of SKILLS) assert.ok(!read(`skills/${s}/SKILL.md`).includes('```'), s);
});

test('the using-warden short form: six rules, doctor first', () => {
  const body = frontmatter(read('skills/using-warden/SKILL.md')).body;
  const rules = body.split('\n').filter((l) => /^[1-6]\. /.test(l));
  assert.equal(rules.length, 6);
  assert.match(rules[0], /`doctor`/);
  assert.ok(words(rules.join(' ')) < 150);
});

test('bootstrap asks the app name before machine checks, pace or starting the tier', () => {
  const steps = read('skills/warden-bootstrap/SKILL.md').split('## Steps\n')[1]?.split('\n## ')[0];
  assert.ok(steps, 'bootstrap steps');
  const name = steps.search(/what is (?:your|the) app called/i);
  assert.ok(name >= 0, 'asks the founder for the app name');
  for (const next of [/\bgit\b/, /\bpace\b/, /\btier_start\b/]) {
    assert.ok(steps.search(next) > name, `${next} comes after the app name`);
  }
});

test('interview collects the idea before payments, one question per message', () => {
  const interview = read('catalog/texts/stages/interview.md');
  const name = interview.search(/\bname\b/i);
  const payment = interview.search(/\bpay\w*/i);
  assert.ok(name >= 0 && payment > name, 'app name comes before payments');
  assert.match(interview, /one question per message/i);
  assert.match(interview, /already answered/i);
  assert.match(interview, /day one/i);
  assert.match(interview, /once confirmed, create `product\.md`/i);
  assert.match(interview, /raw checkpoint lines/i);
});

test('every stage starts with a founder-facing step heading and plain introduction', () => {
  const stages = json('catalog/stages.json');
  stages.forEach(({ key }, index) => {
    const [heading, blank, intro] = read(`catalog/texts/stages/${key}.md`).split('\n');
    assert.ok(heading.startsWith(`# Step ${index + 1} of ${stages.length}: `), key);
    assert.equal(blank, '', key);
    assert.match(intro, /^[A-Z].+\.$/, key);
  });
});

test('AGENTS.md block is marked, starts with the doctor-first rule and stays under 150 words', () => {
  const t = read('skills/using-warden/agents-block.md');
  assert.match(t, /^<!-- warden:start -->/);
  assert.match(t.trim(), /<!-- warden:end -->$/);
  assert.match(t, /Call Warden's `doctor` tool first/);
  assert.ok(words(t) < 150);
});

test('one tool-name reference per adapted agent', () => {
  assert.deepEqual(list('skills/using-warden/references').sort(), ['antigravity-cli.md', 'claude-code.md', 'codex-cli.md', 'copilot-cli.md']);
  for (const f of list('skills/using-warden/references')) assert.match(read(`skills/using-warden/references/${f}`), /Ask the developer/);
});

// ---- phase 5: domain files ----

test('14 domain files, one per catalog domain, each under 600 words with the five parts in order', () => {
  const index = json('catalog/index.json');
  assert.equal(index.domains.length, 14);
  assert.deepEqual(list('skills/warden-baseline/domains').sort(), index.domains.map((d) => `${d.procedure}.md`).sort());
  for (const d of index.domains) {
    const t = read(`skills/warden-baseline/domains/${d.procedure}.md`);
    assert.ok(words(t) < 600, `${d.key} has ${words(t)} words`);
    const heads = [...t.matchAll(/^## (.*)$/gm)].map((m) => m[1]);
    assert.deepEqual(heads, ['Pick', 'Order of work', 'Rules', 'Ask the developer', 'Red flags'], d.key);
    assert.ok(t.includes(`${d.prefix}-01`), `${d.key} names its first rule`);
  }
});

test('every rule id appears in its domain file', () => {
  const index = json('catalog/index.json');
  const prefix = Object.fromEntries(index.domains.map((d) => [d.key, d]));
  for (const r of json('catalog/rules.json')) {
    const t = read(`skills/warden-baseline/domains/${prefix[r.domain].procedure}.md`);
    const num = Number(r.id.split('-')[1]);
    // A rule is covered by its own id or by a range line such as "SEC-14 to SEC-16".
    const covered = t.includes(r.id) || [...t.matchAll(new RegExp(`${prefix[r.domain].prefix}-(\\d\\d) to ${prefix[r.domain].prefix}-(\\d\\d)`, 'g'))].some((m) => num >= +m[1] && num <= +m[2]);
    assert.ok(covered, r.id);
  }
});

test('payments carries the 11-row condition table; legal carries the draft statement', () => {
  const pay = read('skills/warden-baseline/domains/payments.md');
  assert.equal(pay.split('\n').filter((l) => /^\| \d+ \|/.test(l)).length, 11);
  assert.match(read('skills/warden-baseline/domains/legal.md'), /Draft written by Warden from this project's facts\. It is not legal advice\. Have a lawyer review it before you rely on it\./);
});

test('every procedure key in the catalog resolves to a domain file', () => {
  const keys = new Set(json('catalog/index.json').domains.map((d) => d.procedure));
  for (const st of json('catalog/stages.json')) for (const p of st.procedures ?? []) keys.add(p.key);
  for (const k of keys) assert.ok(existsSync(new URL(`skills/warden-baseline/domains/${k}.md`, root)), k);
});

// ---- phase 5: gotchas sheets ----

function parseSheet(text) {
  const parts = text.split(/^## /m);
  const head = parts.shift();
  const table = (s) => Object.fromEntries([...s.matchAll(/^\| ([^|]+?) \| (.*) \|$/gm)].map((m) => [m[1], m[2]]).filter(([k]) => k !== 'Field'));
  return { title: head.match(/^# (.+)$/m)?.[1], header: table(head), entries: parts.map((p) => ({ heading: p.split('\n')[0], fields: table(p) })) };
}

test('every gotchas sheet parses: header, key equals file name, entries complete, one source, a date', () => {
  const files = list('gotchas').filter((f) => f.endsWith('.md'));
  assert.ok(files.length >= 38);
  let total = 0;
  for (const f of files) {
    const key = f.replace(/\.md$/, '');
    const s = parseSheet(read(`gotchas/${f}`));
    assert.ok(s.header.Vendor, `${f} vendor`);
    assert.equal(s.header.Key, key, f);
    assert.ok(['Packages', 'Names', 'Hosts', 'Env', 'Tools', 'Files'].some((k) => s.header[k]), `${f} has a signal`);
    const ids = new Set();
    for (const e of s.entries) {
      const m = e.heading.match(/^([a-z0-9-]+-\d+) (.+)$/);
      assert.ok(m, `${f}: ${e.heading}`);
      assert.ok(m[1].startsWith(`${key}-`), m[1]);
      assert.ok(!ids.has(m[1]), `duplicate ${m[1]}`);
      ids.add(m[1]);
      assert.ok(words(m[2]) < 10, `${m[1]} title`);
      for (const k of ['What it looks like', 'Why it happens', 'Rule to follow', 'How to check', 'Source', 'Date']) assert.ok(e.fields[k], `${m[1]} ${k}`);
      assert.match(e.fields.Source, /^(model knowledge, Jun 2026|.+ read \d{4}-\d\d-\d\d)$/, m[1]);
      assert.match(e.fields.Date, /^\d{4}-\d\d-\d\d$/);
      if (e.fields['Not confirmed']) assert.match(e.fields.Source, / read \d{4}/, `${m[1]} Not confirmed only on read entries`);
      total++;
    }
  }
  assert.equal(total, 120);
});

test('every picked and fallback vendor key has a sheet, and route53 has one', () => {
  const keys = new Set();
  for (const dom of Object.values(json('catalog/picks.json'))) for (const o of dom.options) for (const k of o.vendor_keys ?? []) keys.add(k);
  keys.add('route53');
  for (const k of keys) assert.ok(existsSync(new URL(`gotchas/${k}.md`, root)), k);
});

test('no sheet or skill holds a credential pattern', () => {
  const pat = /(sk_live_|sk_test_|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY)/;
  const files = [...list('gotchas').map((f) => `gotchas/${f}`), ...SKILLS.map((s) => `skills/${s}/SKILL.md`), ...list('agents').map((f) => `agents/${f}`)];
  for (const f of files) assert.doesNotMatch(read(f), pat, f);
});

// ---- phase 6: agents, briefs, commands ----

test('seven agent files whose body equals the brief in the catalog texts', () => {
  assert.deepEqual(list('agents').sort(), AGENTS.map((a) => `${a}.md`).sort());
  for (const a of AGENTS) {
    const { fields, body } = frontmatter(read(`agents/${a}.md`));
    assert.equal(fields.name, a);
    assert.ok(fields.description.length < 1024);
    assert.equal(body.trim(), read(`catalog/texts/briefs/${a}.md`).trim(), `${a} brief matches body`);
  }
});

test('role agents: one question, at most five findings, the verdict values, read-only', () => {
  for (const a of ROLES) {
    const t = read(`catalog/texts/briefs/${a}.md`);
    assert.match(t, /\*\*One question:\*\*/, a);
    assert.match(t, /At most five findings/, a);
    assert.match(t, /`confirmed`, `concern` or `blocker`/, a);
    for (const f of ['verdict', 'finding', 'where', 'rule', 'ask']) assert.match(t, new RegExp(`\\| ${f} \\|`), `${a} ${f}`);
    assert.match(t, /Read-only/, a);
  }
});

test('verifier brief: result fields present; carries no checkpoint, evidence or summary (D-31)', () => {
  const t = read('catalog/texts/briefs/warden-verifier.md');
  for (const f of ['rule', 'result', 'command', 'exit', 'lines', 'note', 'gotchas']) assert.match(t, new RegExp(`\\| ${f} \\|`), f);
  assert.match(t, /`pass`, `fail` or `could_not_run`/);
  assert.doesNotMatch(t, /checkpoint|evidence|summary/i);
});

test('researcher brief: finding fields and the unknown path; fast model', () => {
  const t = read('catalog/texts/briefs/warden-researcher.md');
  for (const f of ['answer', 'findings', 'finding.source', 'finding.page_date', 'finding.read_on', 'finding.quote', 'finding.status']) assert.ok(t.includes(`| ${f} |`), f);
  assert.equal(frontmatter(read('agents/warden-researcher.md')).fields.model, undefined); // Antigravity rejects the tier name haiku, so the agent inherits the session model
});

test('each command starts its skill; start and bootstrap are aliases', () => {
  assert.deepEqual(list('commands').sort(), Object.keys(COMMANDS).map((c) => `${c}.md`).sort());
  for (const [command, skill] of Object.entries(COMMANDS)) {
    const { fields, body } = frontmatter(read(`commands/${command}.md`));
    assert.ok(fields.description);
    assert.ok(body.includes(`Use the \`${skill}\` skill now.`), command);
  }
  assert.equal(read('commands/start.md'), read('commands/warden-bootstrap.md'));
  assert.match(read('commands/warden-waive.md'), /never count as the developer's waiver line/);
});

// ---- lane D sync: the shipped text matches the engine ----

test('agents-block.md is exactly the block `install` writes into AGENTS.md', () => {
  assert.equal(read('skills/using-warden/agents-block.md').trim(), block().trim());
});

test('every agent brief is registered in texts.json and resolves through procedure_get, bare or with the brief/ prefix', async () => {
  const texts = json('catalog/texts.json');
  const s = server();
  for (const a of AGENTS) {
    assert.equal(texts[`brief/${a}`], `texts/briefs/${a}.md`, `${a} registered`);
    for (const key of [a, `brief/${a}`]) {
      const r = await s.call('procedure_get', { key });
      assert.ok(!r.isError, `${key}: ${r.text}`);
      assert.ok(r.text.includes(read(`catalog/texts/briefs/${a}.md`).trim()), `${key} serves the brief`);
    }
  }
});

test('every stage procedure key resolves through procedure_get while its stage is current', async () => {
  const s = server();
  for (const stage of json('catalog/stages.json')) {
    writeJson(s.dir, 'state.json', { seq: 1, tier: { key: 'bootstrap', status: 'live', pace: 'step' }, current_stage: stage.key, stages: {}, rules: {}, owed: [], could_shown: [], catalog_version: '1.0.0' });
    for (const p of stage.procedures) {
      const r = await s.call('procedure_get', { key: p.key });
      assert.ok(!r.isError, `${stage.key}/${p.key}: ${r.text}`);
    }
  }
});
