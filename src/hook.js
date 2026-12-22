// The `hook` subcommand: the hook shim (specs/hooks.md). Reads the agent's payload on standard input,
// answers allow, deny, ask or inject, and always exits zero. Node built-ins only; no network.
import { readFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { join, isAbsolute, resolve, dirname, basename, sep } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { catalog, text } from './catalog.js';
import { findRepo, Store, LockBusyError } from './store.js';
import { readConstitution } from './constitution.js';
import { allHeaders, matches } from './gotchas.js';
import * as G from './gate.js';

const AGENTS = ['claude', 'codex', 'copilot', 'antigravity'];
const EVENTS = ['session_start', 'prompt', 'pre_tool'];
const DOUBLE_RUN_MS = 2000;
const LOCK_WAIT_MS = 1500; // well inside the adapters' five-second hook timeout
const MAX_START_CHARS = 1500;
const BOARD = (p) => p === 'BOARD.md' || p.startsWith('board/');
const INSTRUCTION_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'];
const WARDEN_TOOLS = ['doctor', 'ask', 'init', 'state', 'capability_report', 'tier_start', 'stage_next', 'procedure_get', 'rule_list', 'pick_resolve', 'probe_run', 'evidence_record', 'checkpoint_record', 'stage_complete', 'waiver_record', 'rule_reopen', 'owed_update', 'catalog_update', 'gotchas_get'];

// ---------- normalisers (specs/hooks.md section 2.1; tool names: specs/adapters/*, read 2026-12-22) ----------

const isWardenTool = (name) => /warden/i.test(name) && WARDEN_TOOLS.some((t) => name.endsWith(t));

// Paths and content out of a Codex-style patch ("*** Add File: p", "*** Update File: p", "*** Move to: p").
function parsePatch(patch) {
  const paths = [];
  const added = [];
  for (const l of String(patch).split('\n')) {
    const m = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/.exec(l) || /^\*\*\* Move to: (.+)$/.exec(l);
    if (m) paths.push(m[1].trim());
    else if (l.startsWith('+') && !l.startsWith('+++')) added.push(l.slice(1));
  }
  return { paths, content: added.join('\n') };
}

const CLASS = {
  claude: {
    Read: 'read', Grep: 'read', Edit: 'write', MultiEdit: 'write', Write: 'write', NotebookEdit: 'write', Bash: 'shell',
  },
  codex: { Bash: 'shell', exec_command: 'shell', shell: 'shell', local_shell: 'shell', apply_patch: 'write', Edit: 'write', Write: 'write' },
  copilot: { view: 'read', create: 'write', edit: 'write', str_replace_editor: 'write', apply_patch: 'write', bash: 'shell', powershell: 'shell' },
  antigravity: { read_file: 'read', write_file: 'write', edit_file: 'write', run_command: 'shell' },
};

function toolCall(agent, p) {
  if (agent === 'antigravity') {
    const name = p.toolCall?.name ?? '';
    const args = p.toolCall?.args ?? {};
    if (name === 'call_mcp_tool') return { name: `${args.ServerName}:${args.ToolName}`, args, mcp: true };
    return { name, args };
  }
  if (agent === 'copilot' && 'toolName' in p) {
    let args = p.toolArgs;
    if (typeof args === 'string') {
      try {
        args = JSON.parse(args);
      } catch {
        args = { raw: args };
      }
    }
    return { name: p.toolName ?? '', args: args ?? {} };
  }
  return { name: p.tool_name ?? '', args: p.tool_input ?? {} };
}

export function normalise(agent, event, p) {
  const n = { agent, event };
  if (event === 'prompt') n.prompt = p.prompt ?? p.lastUserInput ?? p.initialPrompt;
  if (event === 'session_start') n.start_kind = p.source;
  if (event !== 'pre_tool') return n;
  const { name, args } = toolCall(agent, p);
  if (isWardenTool(name)) return { ...n, tool_class: 'warden' };
  const cls = CLASS[agent][name] ?? 'other';
  n.tool_class = cls;
  const a = args ?? {};
  if (cls === 'shell') n.command = Array.isArray(a.command) ? a.command.join(' ') : a.command ?? a.CommandLine ?? a.cmd ?? '';
  if (cls === 'read') n.paths = [a.file_path ?? a.path ?? a.Path ?? a.notebook_path, a.glob].filter(Boolean);
  if (cls === 'write') {
    if (name === 'apply_patch') {
      const patch = typeof a === 'string' ? a : a.command ?? a.input ?? a.patch ?? a.raw ?? '';
      Object.assign(n, parsePatch(Array.isArray(patch) ? patch.join('\n') : patch));
    } else {
      n.paths = [a.file_path ?? a.path ?? a.Path ?? a.notebook_path].filter(Boolean);
      const parts = [a.content, a.Content, a.new_string, a.new_str, a.file_text, a.Replacement, a.new_source, ...(a.edits ?? []).map((e) => e.new_string)];
      n.content = parts.filter((x) => typeof x === 'string').join('\n');
    }
  }
  return n;
}

// ---------- outputs per agent (specs/hooks.md section 6) ----------

const EVENT_NAMES = { session_start: 'SessionStart', prompt: 'UserPromptSubmit', pre_tool: 'PreToolUse' };

// d: { decision: 'allow'|'deny'|'ask', reason?, context?, warning? }
export function render(agent, event, d) {
  const ctx = d.context || undefined;
  if (agent === 'antigravity') {
    if (event === 'pre_tool') return d.decision === 'deny' ? { decision: 'deny', reason: d.reason } : {};
    return ctx ? { injectSteps: [{ systemMessage: { systemMessage: ctx } }] } : {};
  }
  if (agent === 'copilot') {
    if (event === 'pre_tool' && d.decision === 'deny') return { permissionDecision: 'deny', permissionDecisionReason: d.reason };
    return ctx ? { additionalContext: ctx } : {};
  }
  // claude and codex share the hook output shape.
  const out = {};
  if (d.warning) out.systemMessage = d.warning;
  if (event === 'pre_tool' && d.decision !== 'allow') {
    out.hookSpecificOutput = { hookEventName: 'PreToolUse', permissionDecision: d.decision, permissionDecisionReason: d.reason };
  }
  if (ctx) out.hookSpecificOutput = { ...(out.hookSpecificOutput ?? { hookEventName: EVENT_NAMES[event] }), additionalContext: ctx };
  return out;
}

// ---------- gates (specs/hooks.md section 3) ----------

const deny = (gate, what, why, next) => ({ decision: 'deny', gate, reason: `Warden denied this call. Gate: ${gate}. What: ${what}. Why: ${why}. Next: ${next}` });

// Resolve through symbolic links: the deepest existing ancestor's real path plus the rest.
function real(abs) {
  let head = abs;
  const rest = [];
  for (;;) {
    try {
      return join(realpathSync(head), ...rest);
    } catch {
      const up = dirname(head);
      if (up === head) return abs;
      rest.unshift(basename(head));
      head = up;
    }
  }
}

// The identity of a directory on disk, or null when it does not exist.
function idOf(p) {
  try {
    const s = statSync(p, { bigint: true });
    return `${s.dev}:${s.ino}`;
  } catch {
    return null;
  }
}

// A path the call touches, relative to the repository (resolved from the payload's working folder and
// through links), or absolute when it lies outside. Inside-ness is decided by the filesystem, not by
// spelling: an ancestor that is the checkout directory on disk (any letter case or Unicode folding the
// filesystem accepts) makes the path inside.
function rel(w, p, followLinks = true) {
  const path = resolve(w.cwd ?? w.root, p);
  w.realRoot ??= real(w.root);
  const root = followLinks ? w.realRoot : w.root;
  const abs = followLinks ? real(path) : path;
  const rootId = idOf(root);
  const parts = abs.split(sep);
  if (rootId) {
    for (let i = parts.length; i > 0; i--) {
      if (idOf(parts.slice(0, i).join(sep) || sep) === rootId) return parts.slice(i).join('/');
    }
    return abs;
  }
  if (abs === root) return '';
  const prefix = root.endsWith(sep) ? root : `${root}${sep}`;
  return abs.startsWith(prefix) ? abs.slice(prefix.length).split(sep).join('/') : abs;
}

// Warden's own folder, except the two parts the agent may write. Case-insensitive, like macOS and Windows.
const WARDEN_WRITABLE = /^\.warden\/(evidence|gotchas)(\/|$)/;
const inWardenState = (p) => {
  const l = p.toLowerCase();
  return (l === '.warden' || l.startsWith('.warden/')) && !WARDEN_WRITABLE.test(l);
};

function segments(cmd) {
  return String(cmd).split(/\|\||&&|[;|&\n]/).map((s) => s.trim()).filter(Boolean);
}

function tokens(seg) {
  return seg.split(/[\s"'`=()<>$]+/).map((t) => t.replace(/^~\//, '').replace(/^\.\//, '')).filter(Boolean);
}

// A token naming Warden's state: `.warden`, `.warden/<file>` or a glob that could reach them, anywhere in a path.
function namesWardenState(token) {
  const t = token.replace(/\\/g, '/').toLowerCase();
  const m = /(?:^|[/:])(\.[^/]*)(\/.*)?$/.exec(t);
  if (!m) return false;
  const [, dir, rest = ''] = m;
  const isWarden = dir === '.warden' || (/[*?[]/.test(dir) && G.globMatchesName(dir, '.warden'));
  return isWarden && !WARDEN_WRITABLE.test(`.warden${rest}`);
}

// Characters that let an allowed check read or expand a file: redirection, substitution, a stdin flag.
const SNEAKY = /[<>`]|\$\(|--stdin/;

const EXISTS_CHECK = /^(?:test|\[\[?)\s+-[efsr]\s+\S+(?:\s*\]\]?)?$|^ls(?:\s+-\w+)*\s+\S+$/;
const IGNORE_CHECK = /^git\s+check-ignore\b/;
const PRINT_ENV = /^(?:env|printenv)\b(?!\s+\S+=)|^export\s+-p\s*$|^set\s*$|^declare\s+-[px]+\s*$/;

function secretsInShell(cmd, w, extra) {
  const secret = (p) => G.isSecretPath(p, extra) || G.isSecretPath(rel(w, p), extra);
  for (const seg of segments(cmd)) {
    if (PRINT_ENV.test(seg) && !/^env\s+\S+=\S*\s+\S/.test(seg)) return { what: 'a command that prints the environment' };
    const named = tokens(seg).filter(secret);
    if (!named.length) continue;
    if (!SNEAKY.test(seg)) {
      if (EXISTS_CHECK.test(seg) || IGNORE_CHECK.test(seg)) continue;
      const cp = /^cp(?:\s+-\w+)*\s+(\S+)\s+(\S+)$/.exec(seg);
      if (cp && /\.(example|sample|template)$/i.test(cp[1]) && !secret(cp[1])) continue;
    }
    return { what: `a command that names the secrets path ${named[0]}` };
  }
  return null;
}

// Git commands that only read or stage, with no redirection: `git add .warden/state.json` is how state is committed.
const GIT_READ = /^git\s+(?:-[^\s]+\s+)*(add|commit|diff|status|log|show|blame|ls-files|check-ignore|grep)\b/;
const WAIVE = /(?:^|[\s/"'])(?:@theworthcoding\/)?warden(?:@[\w.^~-]+)?(?:\.js)?["']?\s+waive\b|waive\.js\b/;

function isDeploy(cmd, con) {
  if (!con) return false;
  const norm = (s) => s.replace(/`/g, '').replace(/\s+/g, ' ').trim();
  const c = norm(cmd);
  const dc = con.facts.deploy_command && norm(con.facts.deploy_command);
  if (dc && c.includes(dc)) return true;
  return (con.picks.ship?.option?.deploy_patterns ?? []).some((p) => new RegExp(p).test(c));
}

function scopeAllows(scope, p) {
  if (isAbsolute(p)) return true; // outside the repository: scope covers the repository only
  if (BOARD(p) || p === 'product.md' || scope === 'repo') return true;
  if (scope === 'warden') return p === 'warden.md' || p.startsWith('.warden/evidence/') || p.startsWith('.warden/gotchas/') || INSTRUCTION_FILES.includes(p);
  return false;
}

function independentGates(n, w) {
  const { con, paths } = w;
  const extra = con?.secretPaths ?? [];
  // 3.1 secrets
  if (n.tool_class === 'read') {
    const p = paths.find((x) => G.isSecretPath(x, extra));
    if (p) return deny('secrets', `reading ${p}`, 'it is on the secrets list; Warden never lets an agent read a secrets file', 'read the example file for variable names; the developer puts values in the secrets file themselves');
  }
  if (n.tool_class === 'shell') {
    const s = secretsInShell(n.command, w, extra);
    if (s) return deny('secrets', s.what, 'secrets files and environment values stay out of the transcript', 'check existence with test -f, check ignoring with git check-ignore, or copy the example file; refer to values by variable name');
  }
  if (n.tool_class === 'write') {
    const p = paths.find((x) => G.isSecretPath(x, extra));
    if (p) return deny('secrets', `writing ${p}`, 'it is on the secrets list', 'ask the developer to put the value into the secrets file themselves; write only the variable name to the example file');
    const cls = G.credentialClass(n.content);
    if (cls) return deny('secrets', `writing a file whose content matches a credential pattern (${cls})`, 'rule SEC-01: no credential value in the repository', 'read the value from an environment variable and register its name in the example file');
  }
  // 3.2 state
  if (n.tool_class === 'write') {
    const p = paths.find(inWardenState);
    if (p) return deny('state', `editing ${p}`, 'rule status changes only through the local server tools', 'call the Warden tool that records the change, for example evidence_record or waiver_record');
  }
  if (n.tool_class === 'shell') {
    for (const seg of segments(n.command)) {
      if (GIT_READ.test(seg) && !SNEAKY.test(seg)) continue;
      if (tokens(seg).some((p) => namesWardenState(p) || inWardenState(rel(w, p))))
        return deny('state', 'a command that names a Warden state file', 'rule status changes only through the local server tools', 'read the file with the read tool, or call the Warden tool that records the change');
    }
  }
  // 3.3 waive
  if (n.tool_class === 'shell' && WAIVE.test(` ${n.command}`))
    return deny('waive', 'running the waive subcommand', 'it is the developer\'s own attested path; an agent running it would forge the attestation', 'ask the developer to run `warden waive <id> "<reason>"` in their own terminal, or to type `warden waive <id>: <reason>` as a message');
}

function stageGates(n, w) {
  const { con, state } = w;
  const live = state?.tier?.status === 'live';
  // 3.4 write scope
  if (n.tool_class === 'write' && live) {
    const scope = catalog().stageByKey.get(state.current_stage)?.write_scope ?? 'repo';
    const p = w.paths.find((x) => !scopeAllows(scope, x));
    if (p) return deny('scope', `writing ${p}`, `the current stage is ${state.current_stage}, whose write scope is ${scope}`, scope === 'none' ? 'only product.md, BOARD.md and board/ are writable now; finish the stage (skill warden-stage)' : 'write only product.md, the board, warden.md, .warden/evidence/, .warden/gotchas/ and agent instruction files until the stage completes');
  }
  // 3.5 deploy
  if (n.tool_class === 'shell' && state?.tier && isDeploy(n.command, con)) {
    const before = G.stagesBefore(state, 'deploy');
    if (live && before.includes(state.current_stage)) {
      const open = G.openMust(state, con, ['scaffold', 'foundation']);
      return deny('deploy', 'a production deploy', `the tier is at stage ${state.current_stage}, before deploy; open MUST rules of scaffold and foundation: ${open.join(', ') || 'none'}`, 'finish the stages in order; production deploys open at the deploy stage');
    }
    if (state.tier.status === 'complete') {
      const open = catalog().rules.filter((r) => r.level === 'must' && G.isOpen(G.statuses(state, con).get(r.id))).map((r) => r.id);
      if (open.length) {
        const msg = `Warden: this production deploy runs with MUST rules open or stale: ${open.join(', ')}. Confirm with the developer, then prove them again.`;
        return w.agent === 'claude' ? { decision: 'ask', reason: msg } : { decision: 'allow', context: msg };
      }
    }
  }
  return { decision: 'allow' };
}

// ---------- injections (specs/hooks.md section 4) ----------

const SOURCE = 'Warden (plugin) says:';

function shortForm() {
  return text('using-warden/short') ?? '';
}

export function sessionText(w, sid) {
  const { state, local, con, root } = w;
  const token = G.newToken();
  const nags = G.dueNags(state, local, con);
  // An item shown in six or more sessions is pinned first with its count (PRD.md section 12).
  const ordered = [...nags.filter((n) => n.sessions >= 6), ...nags.filter((n) => n.sessions < 6)];
  const cut = (t) => (t.length > 95 ? t.slice(0, 94) + '…' : t);
  const lineOf = (n) => `- ${cut(n.text)}${n.sessions >= 3 ? ` (${n.sessions} sessions)` : ''}`;
  const board = G.readBoard(root);
  const errors = local.hook_error_log ?? [];
  const build = (k) => {
    const lines = [SOURCE, shortForm().trim()];
    if (w.projectHint) lines.push(w.projectHint);
    lines.push(G.reorientation(state, con));
    const data = ordered.slice(0, k).map(lineOf);
    if (nags.length > k) data.push(`- and ${nags.length - k} more (see doctor)`);
    if (board?.now.length) data.push('Board Now:', ...board.now.map((x) => `- ${cut(x)}`));
    if (nags.length) lines.push(`Due (${nags.length}), then the board:`);
    else if (board?.now.length) lines.push('Board:');
    if (data.length) lines.push(G.fence(data.join('\n'), 'nags and BOARD.md', token));
    for (const e of errors) lines.push(`Hook error since the last session: ${cut(e)}`);
    return lines.join('\n');
  };
  let k = Math.min(5, ordered.length);
  let out = build(k);
  while (out.length > MAX_START_CHARS && k > 0) out = build(--k);
  G.countShown(local, ordered.slice(0, k), sid); // only the nags the text shows (hooks.md 4.1)
  return out.length > MAX_START_CHARS ? out.slice(0, MAX_START_CHARS - 1) + '…' : out;
}

const OUTSIDE = 'Warden is installed for this agent. The warden-bootstrap skill starts it in this repository.';

const GRANT_LINE = /^\s*warden\s+waive\b/i;
const GRANT = /^\s*warden\s+waive\s+([A-Za-z0-9-]+)\s*:\s*(\S[\s\S]*?)\s*$/i;
const hash = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

function promptReply(n, w, sid) {
  const { local, state, con } = w;
  if (GRANT_LINE.test(n.prompt ?? '')) {
    const m = GRANT.exec(n.prompt);
    const target = m?.[1];
    const known = target && (catalog().ruleById.has(target.toUpperCase()) || catalog().domains.some((d) => d.key === target.toLowerCase()));
    const reason = m?.[2] ?? '';
    const cls = G.credentialClass(reason);
    if (cls) return `${SOURCE} the waiver reason contains what looks like a credential (${cls}), so nothing was stored. Type the line again without the value; credentials belong only in the secrets file.`;
    if (!m || !known || reason.length < 15 || reason.split(/\s+/).length < 3)
      return `${SOURCE} the waiver line was not understood, so nothing was stored. The form is: warden waive <rule id or domain key>: <reason of at least three words>. For example: warden waive SEC-05: the app serves only an API with no pages`;
    const id = catalog().ruleById.has(target.toUpperCase()) ? target.toUpperCase() : target.toLowerCase();
    local.session.captured ??= [];
    const h = hash(n.prompt);
    if (!local.session.captured.includes(h)) {
      local.grants = [...(local.grants ?? []), { target: id, reason, at: new Date().toISOString() }];
      local.session.captured.push(h);
    }
    return `${SOURCE} the developer typed a waiver line for ${id}. A grant exists: call waiver_record with target ${id}; the developer's reason is stored as typed.`;
  }
  const nags = G.dueNags(state, local, con).filter((x) => local.nags?.[x.id]?.last_session !== sid);
  if (state.tier?.status !== 'live' && !nags.length) return '';
  const lines = [`${SOURCE} ${G.reorientation(state, con)}`];
  if (nags.length) {
    G.countShown(local, [nags[0]], sid);
    lines.push(`Due: ${G.nagLine(nags[0], G.newToken())}`);
  }
  return lines.join('\n');
}

function gotchasReminder(n, w, sid) {
  if (n.agent === 'antigravity') return ''; // its pre-tool output carries no text (Q-13 fallback): skip, do not mark
  const { paths } = w;
  const s = w.local.session;
  if (s.id !== sid) return '';
  s.gotchas ??= {};
  const lines = [];
  for (const h of allHeaders(w.root)) {
    if (s.gotchas[h.key] || !matches(h.signals, paths, n.content)) continue;
    s.gotchas[h.key] = 'reminded';
    lines.push(`${SOURCE} this write touches ${h.vendor}; its gotchas sheet was not read in this session. Call gotchas_get with ["${h.key}"] before going on.`);
  }
  return lines.join('\n');
}

// ---------- the run ----------

// The root hooks.json is the Antigravity registration, but Codex and Copilot may load it as well (specs/hooks.md
// section 2, double run). Answer in the format of the payload that actually arrived, so whichever run comes first counts.
function payloadAgent(agent, p) {
  if (agent !== 'antigravity' || 'conversationId' in p || 'workspacePaths' in p || 'toolCall' in p) return agent;
  if ('hook_event_name' in p || 'session_id' in p) return 'codex'; // Codex, or Copilot with Claude-compatible names
  if ('sessionId' in p || 'toolName' in p) return 'copilot';
  return agent;
}

function recordError(local, message) {
  local.hook_errors = (local.hook_errors ?? 0) + 1;
  local.hook_error_log = [...(local.hook_error_log ?? []), message].slice(-5);
}

function decide(agent, event, payload, root, cwd, projectHint) {
  const store = new Store(root);
  const n = normalise(agent, event, payload);
  const con = readConstitution(root);
  const w = { agent, root, cwd, con, projectHint };
  w.paths = (n.paths ?? []).flatMap((p) => [rel(w, p, false), rel(w, p)]);
  const blocked = event === 'pre_tool' ? independentGates(n, w) : undefined;
  const reply = (tx) => {
    const local = tx.local;
    tx.touchLocal();
    const now = new Date();
    local.session.hook_seen = now.toISOString();
    local.session.hook_agent = agent;
    if (n.tool_class === 'warden') local.session.tool_hook_seen = now.toISOString(); // the liveness waivers read (G.hookActive)
    let state;
    let warning;
    if (local.corrupt) {
      recordError(local, 'local.json did not parse; it was set aside as local.json.corrupt-<time>');
      warning = 'Warden hook: .warden/local.json did not parse; it was set aside and a fresh one started (see doctor).';
    }
    try {
      state = store.readState();
    } catch {
      recordError(local, 'the state file does not parse');
      warning = 'Warden hook: .warden/state.json does not parse; the stage gates are off until it is repaired (see doctor).';
      if (event !== 'pre_tool') return { decision: 'allow', context: projectHint, warning };
      state = null;
    }
    Object.assign(w, { state, local });
    if (event === 'session_start' || event === 'prompt') {
      // The same event of the same native session within two seconds is a double run; another session is not.
      const native = payload.session_id ?? payload.sessionId ?? payload.conversationId ?? '';
      const key = hash(`${native}\n${event === 'prompt' ? n.prompt ?? '' : ''}`);
      const last = local.session.last_event;
      if (last && last.event === event && last.hash === key && now - Date.parse(last.at) < DOUBLE_RUN_MS) return { decision: 'allow' };
      local.session.last_event = { event, hash: key, at: now.toISOString() };
      if (event === 'session_start') {
        const sid = `s-${randomBytes(6).toString('hex')}`;
        local.session = { ...local.session, id: sid, count: (local.session.count ?? 0) + 1, gotchas: {}, captured: [] };
        const context = sessionText(w, sid);
        local.hook_error_log = [];
        return { decision: 'allow', context, warning };
      }
      const context = [promptReply(n, w, local.session.id), projectHint].filter(Boolean).join('\n');
      return { decision: 'allow', context, warning };
    }
    const d = blocked ?? stageGates(n, w);
    if (warning) d.warning = warning;
    if (d.decision === 'allow' && n.tool_class === 'write') {
      const r = gotchasReminder(n, w, local.session.id);
      if (r) d.context = [d.context, r].filter(Boolean).join('\n');
    }
    return d;
  };
  try {
    // A decided denial only uses the lock for best-effort diagnostics.
    return store.transact(reply, { waitMs: blocked ? 0 : LOCK_WAIT_MS });
  } catch (e) {
    if (blocked) return blocked;
    if (!(e instanceof LockBusyError) || event !== 'pre_tool') throw e;
    const why = 'another Warden process holds the lock needed to check the current stage';
    const next = 'retry the tool call when the lock clears';
    const warning = `Warden hook error: ${e.message}`;
    if (n.tool_class === 'write' && w.paths.some((p) => !scopeAllows('none', p)))
      return { ...deny('scope', 'a write whose scope could not be checked', why, next), warning };
    if (n.tool_class === 'shell' && isDeploy(n.command, con))
      return { ...deny('deploy', 'a production deploy whose stage could not be checked', why, next), warning };
    return { decision: 'allow', warning };
  }
}

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export async function run(args) {
  const [agentArg, eventArg] = args;
  let agent = AGENTS.includes(agentArg) ? agentArg : 'claude';
  const event = EVENTS.includes(eventArg) ? eventArg : 'pre_tool';
  let root = findRepo(process.cwd()); // so a payload that does not parse is still recorded for doctor
  let d;
  try {
    const raw = readStdin();
    const payload = raw.trim() ? JSON.parse(raw) : {};
    agent = payloadAgent(agent, payload);
    const cwd = resolve(payload.cwd ?? payload.workspacePaths?.[0] ?? process.cwd());
    root = findRepo(cwd);
    const projectHint = agent === 'codex' && event !== 'pre_tool' ? `Pass project_dir=${cwd} on every Warden tool call.` : '';
    if (!root || !existsSync(join(root, '.warden'))) {
      const context = [event === 'session_start' && OUTSIDE, projectHint].filter(Boolean).join('\n');
      d = { decision: 'allow', context };
    } else d = decide(agent, event, payload, root, cwd, projectHint);
  } catch (e) {
    // The catch-all: a broken hook never locks the developer out (specs/hooks.md section 8).
    try {
      if (root && existsSync(join(root, '.warden'))) {
        new Store(root).transact((tx) => {
          recordError(tx.local, String(e?.message ?? e).slice(0, 200));
          tx.touchLocal();
        }, { waitMs: 250 });
      }
    } catch {}
    d = { decision: 'allow', warning: `Warden hook error, call allowed: ${String(e?.message ?? e).slice(0, 200)}` };
  }
  const out = render(agent, event, d);
  process.stdout.write(JSON.stringify(out) + '\n');
  if (d.warning && (agent === 'copilot' || agent === 'antigravity')) process.stderr.write(d.warning + '\n');
  return 0;
}
