// Catalog tests: local server spec section 13 test 14 (eval S-14) and the phase 1 data checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const dir = new URL('../catalog/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const index = load('index.json');
const stages = load('stages.json');
const rules = load('rules.json');
const picks = load('picks.json');
const capabilities = load('capabilities.json');
const texts = load('texts.json');

const count = (list, key) => list.reduce((acc, x) => ({ ...acc, [key(x)]: (acc[key(x)] ?? 0) + 1 }), {});
const must = rules.filter((r) => r.level === 'must');
const prefixOf = Object.fromEntries(index.domains.map((d) => [d.key, d.prefix]));

test('140 unique rule ids; 54 MUST, 57 SHOULD, 29 COULD', () => {
  assert.equal(rules.length, 140);
  assert.equal(new Set(rules.map((r) => r.id)).size, 140);
  assert.deepEqual(count(rules, (r) => r.level), { must: 54, should: 57, could: 29 });
});

test('per-domain counts match the vendor matrix', () => {
  const expected = {
    AUTH: [5, 4, 2], ANA: [2, 3, 2], INT: [3, 4, 2], LOG: [3, 2, 1], SEC: [8, 5, 3], PERF: [3, 5, 2], UI: [2, 4, 2],
    PAY: [5, 4, 2], EML: [3, 4, 2], SHIP: [6, 5, 2], OPS: [4, 4, 2], LEG: [3, 4, 2], GRO: [3, 5, 3], BUG: [4, 4, 2],
  };
  assert.equal(index.domains.length, 14);
  for (const [prefix, [m, s, c]] of Object.entries(expected)) {
    const of = rules.filter((r) => prefixOf[r.domain] === prefix);
    assert.deepEqual([of.filter((r) => r.level === 'must').length, of.filter((r) => r.level === 'should').length, of.filter((r) => r.level === 'could').length], [m, s, c], prefix);
  }
});

test('MUST rules by stage and by proof kind', () => {
  assert.deepEqual(count(must, (r) => r.stage), { scaffold: 6, foundation: 6, deploy: 9, product: 21, surface: 7, operate: 5 });
  assert.deepEqual(count(must, (r) => r.proof.kind), { probe: 12, command: 31, vendor: 10, attest: 1 });
});

test('ids carry a domain prefix and a number, never a level', () => {
  for (const r of rules) {
    assert.match(r.id, /^[A-Z]+-\d{2}$/, r.id);
    assert.equal(r.id.split('-')[0], prefixOf[r.domain], r.id);
    assert.doesNotMatch(r.id, /MUST|SHOULD|COULD/i, r.id);
  }
});

test('every rule has the required fields', () => {
  for (const r of rules) {
    for (const f of ['id', 'domain', 'level', 'stage', 'title', 'intent', 'proof', 'capabilities', 'enforcement', 'since']) assert.ok(r[f] !== undefined && r[f] !== '', `${r.id}.${f}`);
    assert.ok(['probe', 'command', 'vendor', 'attest'].includes(r.proof.kind), r.id);
    assert.ok(r.proof.expect, `${r.id} proof.expect`);
    assert.equal(r.since, index.catalog_version, r.id);
  }
});

test('enforcement: every MUST lists server; exactly the twelve MUST rules of scaffold and foundation list hook', () => {
  for (const r of must) assert.ok(r.enforcement.includes('server'), r.id);
  const hooked = rules.filter((r) => r.enforcement.includes('hook'));
  assert.equal(hooked.length, 12);
  for (const r of hooked) {
    assert.equal(r.level, 'must', r.id);
    assert.ok(['scaffold', 'foundation'].includes(r.stage), r.id);
  }
  assert.deepEqual(hooked.map((r) => r.id).sort(), must.filter((r) => ['scaffold', 'foundation'].includes(r.stage)).map((r) => r.id).sort());
  for (const r of rules.filter((r) => r.level === 'should')) assert.deepEqual(r.enforcement, ['nag'], r.id);
  for (const r of rules.filter((r) => r.level === 'could')) assert.deepEqual(r.enforcement, ['once'], r.id);
});

test('every SHOULD rule has a nag line, and only SHOULD rules do', () => {
  for (const r of rules) {
    if (r.level === 'should') assert.ok(typeof r.nag === 'string' && r.nag.length > 0 && !r.nag.includes('\n'), r.id);
    else assert.equal(r.nag, undefined, r.id);
  }
});

test('every probe rule has a probe of type http, dns or file; no other rule has one', () => {
  for (const r of rules) {
    if (r.proof.kind !== 'probe') { assert.equal(r.proof.probe, undefined, r.id); continue; }
    const p = r.proof.probe;
    assert.ok(['http', 'dns', 'file'].includes(p.type), r.id);
    if (p.type === 'http') {
      assert.ok(p.base.length > 0 && p.base.every((b) => ['local_url', 'production_url'].includes(b)), r.id);
      assert.ok(p.requests.length > 0 && p.requests.every((q) => q.path && q.match), r.id);
    }
    if (p.type === 'dns') assert.ok(p.lookups.length > 0 && p.domain.within_fact === 'production_url', r.id);
    if (p.type === 'file') assert.ok(p.checks.length > 0 && p.checks.every((c) => ['exists', 'ignored', 'contains'].includes(c.check)), r.id);
  }
});

test('every capability id and stage key a rule names exists', () => {
  const capIds = new Set(capabilities.map((c) => c.id));
  const stageKeys = new Set(stages.map((s) => s.key));
  for (const r of rules) {
    assert.ok(stageKeys.has(r.stage), `${r.id} stage ${r.stage}`);
    for (const c of r.capabilities) assert.ok(capIds.has(c), `${r.id} capability ${c}`);
  }
  for (const s of stages) for (const c of s.capabilities) assert.ok(capIds.has(c), `${s.key} capability ${c}`);
  for (const t of index.tiers) for (const c of t.capabilities) assert.ok(capIds.has(c), `${t.key} capability ${c}`);
});

test('sixteen capabilities with unique ids and a valid first door', () => {
  assert.equal(capabilities.length, 16);
  assert.equal(new Set(capabilities.map((c) => c.id)).size, 16);
  const doors = new Set([null, 'tier_start', ...stages.map((s) => s.key)]);
  for (const c of capabilities) {
    for (const f of ['label', 'check', 'repair']) assert.ok(c[f], `${c.id}.${f}`);
    assert.equal(typeof c.login, 'boolean', c.id);
    assert.ok(doors.has(c.first_door), c.id);
  }
});

test("no rule needs a capability whose first door comes after the rule's stage", () => {
  const order = stages.map((s) => s.key);
  const door = Object.fromEntries(capabilities.map((c) => [c.id, c.first_door]));
  for (const r of rules) {
    for (const c of r.capabilities) {
      const d = door[c];
      assert.ok(d === 'tier_start' || (d !== null && order.indexOf(d) <= order.indexOf(r.stage)), `${r.id} (${r.stage}) needs ${c}, first door ${d}`);
    }
  }
});

test('stage order, write scopes and developer stops equal the bootstrap tier table', () => {
  const expected = [
    ['interview', 'none', true], ['stack', 'none', true], ['constitution', 'warden', true], ['scaffold', 'repo', false],
    ['provision', 'repo', true], ['foundation', 'repo', false], ['deploy', 'repo', true], ['product', 'repo', false],
    ['surface', 'repo', false], ['operate', 'repo', true], ['verify', 'repo', false], ['handoff', 'repo', true],
  ];
  assert.deepEqual(stages.map((s) => [s.key, s.write_scope, s.developer_stop]), expected);
  assert.equal(index.tiers.length, 1);
  assert.equal(index.tiers[0].key, 'bootstrap');
  assert.deepEqual(index.tiers[0].stages, expected.map(([k]) => k));
});

test('stages carry every required field; receives name earlier stages only', () => {
  const order = stages.map((s) => s.key);
  for (const [i, s] of stages.entries()) {
    for (const f of ['key', 'instructions', 'produces', 'reports', 'receives', 'procedures', 'capabilities', 'write_scope', 'developer_stop']) assert.ok(s[f] !== undefined, `${s.key}.${f}`);
    assert.ok(s.produces.length > 0 && s.reports.length > 0, s.key);
    for (const k of s.receives) assert.ok(order.indexOf(k) > -1 && order.indexOf(k) < i, `${s.key} receives ${k}`);
    for (const p of s.procedures) assert.ok(p.key && p.label, s.key);
  }
  assert.deepEqual(stages.find((s) => s.key === 'verify').receives, []);
});

test('the texts index has one existing instruction body per stage', () => {
  for (const s of stages) {
    const path = texts[s.instructions];
    assert.ok(path, `${s.key} instructions key`);
    assert.ok(existsSync(new URL(path, dir)), `${s.key} body ${path}`);
  }
});

test('every pick has the four money fields and a vendor key, except practices', () => {
  assert.deepEqual(Object.keys(picks).sort(), index.domains.map((d) => d.key).sort());
  const capIds = new Set(capabilities.map((c) => c.id));
  for (const [domain, p] of Object.entries(picks)) {
    assert.ok(p.options.length > 0, domain);
    for (const o of p.options) {
      for (const f of ['cost_now', 'first_paid_step', 'growth_trigger', 'exit_path']) assert.ok(o[f], `${o.id}.${f}`);
      assert.ok(['blessed', 'fallback', 'move_out'].includes(o.kind), o.id);
      if (o.practice) assert.deepEqual(o.vendor_keys, [], o.id);
      else assert.ok(o.vendor_keys.length > 0, `${o.id} vendor keys`);
      for (const k of o.vendor_keys) assert.match(k, /^[a-z0-9-]+$/, o.id);
      for (const c of o.capabilities) assert.ok(capIds.has(c), `${o.id} capability ${c}`);
      for (const pat of o.deploy_patterns ?? []) new RegExp(pat);
    }
  }
});

test('payments carry the eleven-row condition table, each row naming known options', () => {
  const p = picks.payments;
  assert.deepEqual(p.condition_rows.map((r) => r.row), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const ids = new Set(p.options.map((o) => o.id));
  for (const r of p.condition_rows) {
    for (const id of r.options) assert.ok(ids.has(id), `row ${r.row} option ${id}`);
    assert.ok(r.seller_country === 'any' || r.seller_country === 'IN' || p.country_sets[r.seller_country], `row ${r.row}`);
  }
  assert.deepEqual(p.condition_rows[0].options, [], 'row 1: nothing sold, no pick');
});

test('the ship hosts list deploy patterns', () => {
  for (const o of picks.ship.options) assert.ok(o.deploy_patterns?.length > 0, o.id);
});
