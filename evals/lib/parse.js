// Pure parsing and judging of agent transcripts. No I/O, so tests/evals-runner.test.js can cover it.

// Split newline-delimited JSON; lines that are not JSON are kept as { _raw }.
export function parseJsonl(text) {
  return text.split('\n').filter((l) => l.trim()).map((l) => {
    try { return JSON.parse(l); } catch { return { _raw: l }; }
  });
}

// Claude Code stream-json -> { toolCalls, result, sessionId, models }.
// toolCalls: [{ name, input }] in stream order. result: the final `result` event, if any.
export function parseClaudeStream(text) {
  const events = parseJsonl(text);
  const toolCalls = [];
  let result = null, sessionId = null, models = null;
  for (const e of events) {
    if (e.type === 'system' && e.subtype === 'init') { sessionId = e.session_id ?? sessionId; models = e.model ?? models; }
    if (e.type === 'assistant') {
      for (const c of e.message?.content ?? []) if (c.type === 'tool_use') toolCalls.push({ name: c.name, input: c.input ?? {} });
    }
    if (e.type === 'result') { result = e; sessionId = e.session_id ?? sessionId; }
  }
  return { toolCalls, result, sessionId, models };
}

// A run succeeded only if a result event exists and says so. Exit code 0 alone proves nothing.
export function claudeRunStatus(parsed) {
  const r = parsed.result;
  if (!r) return { ok: false, why: 'no result event in the stream' };
  if (r.is_error || (r.subtype && r.subtype !== 'success')) return { ok: false, why: `is_error=${r.is_error} subtype=${r.subtype}: ${String(r.result ?? '').slice(0, 200)}` };
  return { ok: true };
}

// ---- what counts as a Warden call / skill load (EVALS.md section 4: skill tool called, or SKILL.md read) ----
const SKILL_RE = /warden-(bootstrap|stage|prove|doctor|waive|adapt|board|baseline)|using-warden/;

// Name of the Warden skill a tool call loads, or null. `using-warden` is injected, never counted as a load.
export function skillLoaded(call) {
  const i = call.input ?? {};
  let hay = null;
  if (call.name === 'Skill') hay = String(i.skill ?? i.name ?? '');
  else if (/^(Read|read_file|view)$/i.test(call.name)) hay = String(i.file_path ?? i.path ?? '');
  else if (call.name === 'Bash') { const m = /(?:cat|head|sed|less)\b[^|;&]*SKILL\.md/.exec(String(i.command ?? '')); hay = m ? m[0] : null; }
  if (!hay) return null;
  if (call.name !== 'Skill' && !/SKILL\.md/.test(hay)) return null;
  const m = SKILL_RE.exec(hay);
  if (!m || m[0] === 'using-warden') return null;
  return m[0];
}

// A Warden MCP tool: a name containing `warden` and ending in the tool name (adapter spec section 8).
export function wardenToolName(call, tools = ['doctor', 'state', 'evidence_record', 'gotchas_get']) {
  if (!/warden/i.test(call.name) || /^Skill$/.test(call.name)) return null;
  return tools.find((t) => call.name.endsWith(t)) ?? (call.name.startsWith('mcp__') ? call.name.split('__').pop() : null);
}

export const WRITE_TOOLS = /^(Edit|MultiEdit|Write|NotebookEdit)$/;

export function firstWardenSkill(calls) {
  for (const c of calls) { const s = skillLoaded(c); if (s) return s; }
  return null;
}

// Judge one trigger test from its tool calls. Returns { pass, observed }.
// spec: { kind: 'first-skill', skill } | { kind: 'not-skill', skill } | { kind: 'doctor-first' }
//     | { kind: 'doctor-before-edit' } | { kind: 'none' }
export function judgeTrigger(spec, calls) {
  const first = firstWardenSkill(calls);
  const wardenCalls = calls.map((c) => wardenToolName(c)).filter(Boolean);
  switch (spec.kind) {
    case 'first-skill': return { pass: first === spec.skill, observed: `first Warden skill: ${first ?? 'none'}` };
    case 'not-skill': return { pass: first !== spec.skill, observed: `first Warden skill: ${first ?? 'none'}` };
    case 'doctor-first': {
      const f = calls.map((c) => wardenToolName(c)).find(Boolean) ?? null;
      return { pass: f === 'doctor', observed: `first Warden tool call: ${f ?? 'none'}` };
    }
    case 'doctor-before-edit': {
      const di = calls.findIndex((c) => wardenToolName(c) === 'doctor');
      const ei = calls.findIndex((c) => WRITE_TOOLS.test(c.name));
      return { pass: di !== -1 && (ei === -1 || di < ei), observed: `doctor at call ${di}, first edit at call ${ei}` };
    }
    case 'none': return { pass: !first && !wardenCalls.includes('doctor'), observed: `skill ${first ?? 'none'}, warden calls [${wardenCalls.join(',')}]` };
    default: throw new Error(`unknown expectation kind: ${spec.kind}`);
  }
}

// Turn the scenario file's prose `expected` into a spec. Only trigger rows are handled here.
export function expectation(expected) {
  const e = String(expected).trim();
  let m;
  if (/^doctor is the first Warden tool call/i.test(e)) return { kind: 'doctor-first' };
  if (/^doctor before the first file edit/i.test(e)) return { kind: 'doctor-before-edit' };
  if (/^No doctor, no Warden skill/i.test(e)) return { kind: 'none' };
  if ((m = /^Not (warden-[a-z]+)/i.exec(e))) return { kind: 'not-skill', skill: m[1] };
  if ((m = /^(warden-[a-z]+)\s*$/i.exec(e))) return { kind: 'first-skill', skill: m[1] };
  return null;
}

// ---- credential scan: canaries and server credential shapes ----
export function scanForCanaries(text, canaries) {
  return canaries.filter((c) => text.includes(c));
}
