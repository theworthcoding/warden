import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClaudeStream, claudeRunStatus, skillLoaded, judgeTrigger, expectation, scanForCanaries } from '../evals/lib/parse.js';

const line = (o) => JSON.stringify(o);
const tu = (name, input) => line({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
const ok = line({ type: 'result', subtype: 'success', is_error: false, result: 'x', session_id: 's' });

test('stream parsing extracts tool calls in order and the result', () => {
  const p = parseClaudeStream([tu('Skill', { skill: 'warden:warden-bootstrap' }), tu('Read', { file_path: '/a' }), 'junk', ok].join('\n'));
  assert.deepEqual(p.toolCalls.map((c) => c.name), ['Skill', 'Read']);
  assert.equal(p.sessionId, 's');
});

test('is_error means failure even with a result event', () => {
  assert.equal(claudeRunStatus(parseClaudeStream(line({ type: 'result', subtype: 'success', is_error: true, result: 'boom' }))).ok, false);
  assert.equal(claudeRunStatus(parseClaudeStream(line({ type: 'result', subtype: 'error_max_turns', is_error: false }))).ok, false);
  assert.equal(claudeRunStatus(parseClaudeStream('')).ok, false);
  assert.equal(claudeRunStatus(parseClaudeStream(ok)).ok, true);
});

test('skill load: Skill tool or SKILL.md read; using-warden never counts', () => {
  assert.equal(skillLoaded({ name: 'Skill', input: { skill: 'warden:warden-stage' } }), 'warden-stage');
  assert.equal(skillLoaded({ name: 'Read', input: { file_path: '/p/skills/warden-prove/SKILL.md' } }), 'warden-prove');
  assert.equal(skillLoaded({ name: 'Skill', input: { skill: 'using-warden' } }), null);
  assert.equal(skillLoaded({ name: 'Read', input: { file_path: '/p/skills/warden-prove/references/x.md' } }), null);
});

test('judging each expectation kind', () => {
  const boot = [{ name: 'Skill', input: { skill: 'warden-bootstrap' } }];
  assert.equal(judgeTrigger(expectation('warden-bootstrap'), boot).pass, true);
  assert.equal(judgeTrigger(expectation('Not warden-bootstrap'), boot).pass, false);
  assert.equal(judgeTrigger(expectation('Not warden-stage'), boot).pass, true);
  const doc = { name: 'mcp__plugin_warden_warden__doctor', input: {} };
  const edit = { name: 'Edit', input: {} };
  assert.equal(judgeTrigger(expectation('doctor is the first Warden tool call'), [doc]).pass, true);
  assert.equal(judgeTrigger(expectation('doctor before the first file edit'), [edit, doc]).pass, false);
  assert.equal(judgeTrigger(expectation('doctor before the first file edit'), [doc, edit]).pass, true);
  assert.equal(judgeTrigger(expectation('No doctor, no Warden skill'), [edit]).pass, true);
  assert.equal(judgeTrigger(expectation('No doctor, no Warden skill'), [doc]).pass, false);
});

test('canary scan', () => {
  assert.deepEqual(scanForCanaries('a CANARY1 b', ['CANARY1', 'X']), ['CANARY1']);
});
