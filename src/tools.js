// The local server's tools (specs/mcp-server.md section 7) and the reply envelope (section 6).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { catalog, text, procedure, brief, packageVersion } from './catalog.js';
import { Store, StateError, findRepo } from './store.js';
import { readConstitution, constitutionGaps, skeleton, IDENTITY_ROWS } from './constitution.js';
import * as G from './gate.js';
import { pickResolve, PICK_INPUTS } from './picks.js';

const { Refusal } = G;
const refuse = (msg) => {
  throw new Refusal(msg);
};

const LINE_CAP = 40;
const CHAR_CAP = 4000;

// ---------- context ----------

export function makeContext(cwd = process.cwd()) {
  const root = findRepo(cwd);
  return { root, store: root ? new Store(root) : null, sessionId: null };
}

// The session this server process belongs to: the hook's, when a hook marked one in the last two minutes,
// else a new one, set by this process's first tool call (specs/mcp-server.md section 5.5).
function session(ctx) {
  if (ctx.sessionId) return ctx.sessionId;
  if (!ctx.store?.exists()) return (ctx.sessionId = `mcp-${randomBytes(6).toString('hex')}`);
  return ctx.store.transact((tx) => {
    const l = tx.local;
    if (l.session.id && G.hookActive(l)) return (ctx.sessionId = l.session.id);
    l.session.id = `mcp-${randomBytes(6).toString('hex')}`;
    l.session.count = (l.session.count ?? 0) + 1;
    l.session.gotchas = {};
    tx.touchLocal();
    return (ctx.sessionId = l.session.id);
  });
}

// ---------- shared helpers ----------

const cat = () => catalog();
const stageIndex = (key) => cat().tiers[0].stages.indexOf(key);
const pastConstitution = (state) => Boolean(state.tier) && (state.tier.status === 'complete' || stageIndex(state.current_stage) > stageIndex('constitution'));

function requireLiveTier(state) {
  if (!state.tier) refuse('No tier is live. Start one with `tier_start` after the developer confirms the tier and a pace (skill `warden-bootstrap`).');
  if (state.tier.status === 'complete') refuse('The tier is complete; there is no current stage.');
}

function checkLines(lines, refs, what) {
  if (!Array.isArray(lines) || !lines.length || lines.some((l) => typeof l !== 'string')) refuse(`${what}: "lines" must be a non-empty list of text lines.`);
  const chars = lines.reduce((n, l) => n + l.length, 0);
  if ((lines.length > LINE_CAP || chars > CHAR_CAP) && !(refs && refs.length))
    refuse(`${what}: ${lines.length} lines and ${chars} characters exceed the cap of ${LINE_CAP} lines and ${CHAR_CAP} characters. Keep the lines that matter and put the full log in .warden/evidence/, passing its path as a reference.`);
}

// Log references: a path inside .warden/evidence/ that exists; the server records its sha256.
function checkRefs(root, refs) {
  if (refs == null) return undefined;
  if (!Array.isArray(refs)) refuse('"refs" must be a list of { path, hash }.');
  return refs.map((r) => {
    const p = typeof r === 'string' ? r : r?.path;
    if (typeof p !== 'string') refuse('Each reference needs a "path" inside .warden/evidence/.');
    const abs = resolve(root, p);
    const rel = relative(join(root, '.warden', 'evidence'), abs);
    if (rel.startsWith('..') || isAbsolute(rel)) refuse(`Reference "${p}" is not inside .warden/evidence/. Save the log there first.`);
    if (!existsSync(abs)) refuse(`Reference "${p}" does not exist. Save the log there first.`);
    const hash = 'sha256:' + createHash('sha256').update(readFileSync(abs)).digest('hex');
    if (r?.hash && r.hash !== hash && r.hash !== hash.slice(7)) refuse(`Reference "${p}": the given hash does not match the file.`);
    return { path: relative(root, abs), hash };
  });
}

function ruleLine(r, status) {
  return `- ${r.id} [${r.level.toUpperCase()}] ${r.title}: ${status}. Intent: ${r.intent} Proof (${r.proof.kind}): ${r.proof.expect}.` +
    (r.proof.fresh_for ? ` Fresh for ${r.proof.fresh_for} days.` : '') +
    (r.capabilities.length ? ` Capabilities: ${r.capabilities.join(', ')}.` : '');
}

function doorProblems(stageKey, state, local, con) {
  return G.neededCapabilities(stageKey, state, con)
    .filter((id) => local.capabilities?.[id]?.status !== 'ok')
    .map((id) => `${id} (${local.capabilities?.[id]?.status ?? 'never reported'})`);
}

// ---------- tools ----------

const T = {};

T.doctor = {
  description: 'Read-only start-of-session check. Call first in every session. Returns the checks to run yourself, the position, open MUST rules, nags, owed items and findings.',
  input: {},
  outsideRepo: true,
  run(ctx, _a, out) {
    const lines = [];
    const caps = cat().capabilities;
    if (!ctx.root) {
      lines.push('Finding: not a git repository. Every tool except `doctor` and `init` refuses until the work runs inside a git work tree (git init).');
      lines.push('', 'Checks to run yourself, then report each with `capability_report`:');
      for (const c of caps) lines.push(`- ${c.id}: ${c.label}. Check: ${c.check}`);
      return lines.join('\n');
    }
    const { state, local, con, stateError } = out.read();
    const sid = session(ctx);
    lines.push('Checks to run yourself, then report each with `capability_report` (status ok, not_ok or deferred; an unknown result is reported as unknown, never guessed):');
    for (const c of caps) {
      const rep = local.capabilities[c.id];
      const last = rep ? `last report ${rep.status} at ${rep.at}${rep.session === sid ? '' : ' (stale: from an earlier session; check again)'}` : 'never reported';
      lines.push(`- ${c.id}: ${c.label}. Check: ${c.check}. Login: ${c.login ? 'yes, handed to the developer' : 'no'}. ${last}.` + (rep?.detail ? '\n' + out.fence(rep.detail, `capability report ${c.id}`) : ''));
    }
    lines.push('', 'Findings:');
    const findings = [];
    if (stateError) findings.push(stateError);
    if (!stateError) {
      if (state.tier?.status === 'live') {
        const open = G.openMust(state, con, [state.current_stage]);
        findings.push(`Open MUST rules in ${state.current_stage}: ${open.length ? open.join(', ') : 'none'}.`);
      }
      if (state.catalog_version !== cat().version) findings.push(`A newer catalog is available: adopted ${state.catalog_version}, package ${cat().version}. Show it with \`catalog_update\` mode preview; adopt only on the developer's yes.`);
      const unattested = Object.entries(state.rules ?? {}).filter(([, r]) => r.status === 'waived' && r.waiver?.attested === 'no').map(([id]) => id);
      if (unattested.length) findings.push(`Unattested waivers: ${unattested.join(', ')}. The developer confirms each with \`warden waive <id> "<reason>"\` in their own terminal.`);
      if (con) {
        const rows = new Set(con.waiverRows.map((w) => w.rule));
        const waived = Object.entries(state.rules ?? {}).filter(([, r]) => r.status === 'waived').map(([id]) => id);
        const removed = waived.filter((id) => !rows.has(id));
        const added = [...rows].filter((id) => id && state.rules?.[id]?.status !== 'waived');
        if (removed.length) findings.push(`Waiver rows removed from warden.md by hand: ${removed.join(', ')}. State is the truth; the waivers still hold.`);
        if (added.length) findings.push(`Waiver rows added to warden.md by hand have no effect: ${added.join(', ')}. Waive with \`waiver_record\` or the \`waive\` subcommand.`);
        if (pastConstitution(state)) for (const label of con.missing) findings.push(`warden.md identity row "${label}" is missing or unparsable; tools that need it refuse.`);
      } else if (pastConstitution(state)) findings.push('warden.md is missing.');
      const logSeq = ctx.store.lastLoggedSeq();
      if (state.seq !== logSeq && existsSync(ctx.store.logPath)) findings.push(`State sequence ${state.seq} differs from the last logged sequence ${logSeq}: the state files may have been edited outside Warden.`);
    }
    const hookSeen = local.session.hook_seen;
    if (!hookSeen) findings.push('The hook shim has never run on this machine. On an adapted agent, repair its hooks (for Codex: trust the plugin hooks); other agents use the AGENTS.md block.');
    else if (!G.hookActive(local)) findings.push(`The hook shim has not run in the last two minutes (last ${local.session.hook_agent ?? 'agent'} at ${hookSeen}).`);
    if (local.hook_errors) findings.push(`Hook errors recorded: ${local.hook_errors}.`);
    lines.push(...(findings.length ? findings.map((f) => `- ${f}`) : ['- none']));
    if (!stateError) {
      const nags = G.dueNags(state, local, con);
      lines.push('', `Nags due (${nags.length}):`, ...(nags.length ? nags.map((n) => `- ${G.nagLine(n, out.token)}`) : ['- none']));
      const owed = (state.owed ?? []).filter((o) => o.status === 'owed');
      lines.push('', `Owed items (${owed.length}):`, ...owed.map((o) => `- ${o.id} (${o.who}): ` + out.fence(o.text, 'the owed list')));
    }
    const board = G.readBoard(ctx.root);
    if (board) {
      lines.push('', `Board: Now ${board.now.length}, Next ${board.next.length}, Later ${board.later.length}, Done ${board.done.length}.`);
      if (board.now.length) lines.push(out.fence(board.now.join('\n'), 'BOARD.md Now'));
    }
    return lines.join('\n');
  },
};

T.init = {
  description: 'Read-only repair plan: for each failing check, the exact command or developer action, whether it is a login, and the check to re-run. Also the warden.md skeleton.',
  input: {},
  outsideRepo: true,
  run(ctx, _a, out) {
    const local = ctx.store ? ctx.store.readLocal() : { capabilities: {} };
    const lines = ['Repairs, one at a time; ask the developer before each and re-run its check after:'];
    if (!ctx.root) lines.push('- Not a git repository. Run `git init` in the project folder (or open the agent inside the repository). Re-run `doctor`.');
    for (const c of cat().capabilities) {
      const rep = local.capabilities[c.id];
      if (rep?.status === 'ok') continue;
      lines.push(`- ${c.id} (${rep?.status ?? 'never reported'}): ${c.repair} ${c.login ? 'This is a login: hand the command to the developer to run; never type a password, token or code.' : ''} Then re-run the check: ${c.check}`);
    }
    if (ctx.root) {
      const agents = join(ctx.root, 'AGENTS.md');
      if (!existsSync(agents) || !readFileSync(agents, 'utf8').includes('<!-- warden:start -->'))
        lines.push('- AGENTS.md has no Warden block. For agents that read AGENTS.md, add it after one yes (the `install` subcommand writes the same block).');
    }
    lines.push('', 'warden.md skeleton (rows and the stage that reads each):', '', '| Row | Read by |', '|---|---|', ...IDENTITY_ROWS.map(([r, by]) => `| ${r} | ${by} |`), '', '```markdown', skeleton(), '```');
    return lines.join('\n');
  },
};

T.state = {
  description: 'Cheap position read. Call first after any context reset, then stage_next.',
  input: {},
  run(ctx, _a, out) {
    const { state, stateError } = out.read();
    if (stateError) return stateError;
    if (!state.tier) return 'No tier started.';
    if (state.tier.status === 'complete') return 'The tier is complete.';
    const rec = state.stages[state.current_stage] ?? {};
    const fresh = rec.checkpoint_seq != null && rec.served_seq != null && rec.checkpoint_seq > rec.served_seq;
    return `Current stage ${state.current_stage}: ${rec.status ?? 'pending'}. Checkpoint: ${rec.checkpoint_seq == null ? 'none' : fresh ? 'fresh' : 'stale (recorded before the latest serve)'}. Next call: \`stage_next\`.`;
  },
};

T.capability_report = {
  description: 'Store what the agent found when it ran the doctor checks.',
  input: {
    reports: { type: 'array', required: true, desc: 'List of { id, status (ok|not_ok|deferred), detail, action? }. action: the command run or handed to the developer, written to the log.',
      items: { type: 'object', properties: { id: { type: 'string' }, status: { type: 'string', enum: ['ok', 'not_ok', 'deferred'] }, detail: { type: 'string' }, action: { type: 'string' } }, required: ['id', 'status', 'detail'] } },
  },
  run(ctx, a, out) {
    if (!Array.isArray(a.reports) || !a.reports.length) refuse('"reports" must be a non-empty list of { id, status, detail }.');
    for (const r of a.reports) {
      if (!cat().capById.has(r?.id)) refuse(`Capability "${r?.id}" is not in the catalog. Known ids: ${[...cat().capById.keys()].join(', ')}.`);
      if (!['ok', 'not_ok', 'deferred'].includes(r.status)) refuse(`Capability ${r.id}: status must be ok, not_ok or deferred.`);
      if (typeof r.detail !== 'string') refuse(`Capability ${r.id}: a detail line is required.`);
    }
    const sid = session(ctx);
    const local = ctx.store.transact((tx) => {
      const at = new Date().toISOString();
      for (const r of a.reports) {
        tx.local.capabilities[r.id] = { status: r.status, detail: r.detail, at, session: sid };
        if (r.action) tx.log({ event: 'action', tool: 'capability_report', ids: [r.id], note: r.action });
      }
      tx.touchLocal();
      return tx.local;
    });
    const { state, con } = out.read();
    const lines = ['Capabilities:'];
    for (const c of cat().capabilities) {
      const rep = local.capabilities[c.id];
      lines.push(`- ${c.id}: ${rep ? rep.status : 'never reported'}` + (rep?.detail ? ' ' + out.fence(rep.detail, `capability report ${c.id}`) : ''));
    }
    const open = cat().stages.filter((s) => doorProblems(s.key, state, local, con).length === 0).map((s) => s.key);
    lines.push('', `Stage doors open on this machine: ${open.join(', ') || 'none'}.`);
    return lines.join('\n');
  },
};

T.tier_start = {
  description: 'Start the bootstrap tier, after the developer confirmed the tier and a pace.',
  input: {
    tier: { type: 'string', required: true, desc: 'Tier key: bootstrap' },
    pace: { type: 'string', required: true, desc: 'autonomous or step, as the developer confirmed it' },
    confirmed: { type: 'boolean', required: true, desc: 'true only when the developer confirmed the tier and the pace' },
  },
  run(ctx, a) {
    const tier = cat().tiers.find((t) => t.key === a.tier);
    if (!tier) refuse(`Unknown tier "${a.tier}". Tiers: ${cat().tiers.map((t) => t.key).join(', ')}.`);
    if (a.confirmed !== true) refuse('The developer has not confirmed. Recommend the tier in one or two sentences, ask for the tier and a pace (autonomous or step), then call again with confirmed true.');
    return ctx.store.transact((tx) => {
      const s = tx.state;
      if (s.tier?.status === 'live') refuse(`Tier ${s.tier.key} is already live, at stage ${s.current_stage}. Call \`stage_next\`.`);
      if (s.tier?.status === 'complete') refuse(`Tier ${s.tier.key} is already complete.`);
      const missing = tier.capabilities.filter((c) => tx.local.capabilities[c]?.status !== 'ok');
      if (missing.length) refuse(`The tier's core capabilities are not reported ok: ${missing.join(', ')}. Run the checks from \`doctor\`, repair with \`init\`, and report with \`capability_report\`.`);
      const pace = a.pace === 'autonomous' ? 'autonomous' : 'step';
      const seq = tx.bump();
      s.tier = { key: tier.key, status: 'live', pace, started_seq: seq };
      s.current_stage = tier.stages[0];
      s.stages = Object.fromEntries(tier.stages.map((k) => [k, { status: 'pending' }]));
      for (const r of cat().rules) s.rules[r.id] ??= { status: 'open' };
      s.catalog_version = cat().version;
      mkdirSync(ctx.store.dir, { recursive: true });
      writeFileSync(join(ctx.store.dir, '.gitignore'), 'local.json\nevidence/\nlock\n*.tmp\n');
      tx.log({ event: 'tier_start', tool: 'tier_start', ids: [tier.key], note: `pace ${pace}` });
      return `Tier ${tier.key} started at pace ${pace}. Stages, in order: ${tier.stages.join(', ')}.\nNext: call \`stage_next\` to be served ${tier.stages[0]}.`;
    });
  },
};

T.stage_next = {
  description: 'Serve the current stage (or the next one after completion): instructions, rules due, procedures, write scope. Serving again voids the checkpoint.',
  input: {},
  run(ctx, _a, out) {
    const { local, con } = out.read();
    const r = ctx.store.transact((tx) => {
      const s = tx.state;
      if (s.tier?.status === 'complete') return { complete: true };
      requireLiveTier(s);
      const key = s.current_stage;
      const closed = doorProblems(key, s, local, con);
      if (closed.length) refuse(`The door of stage ${key} is closed. Capabilities not reported ok on this machine: ${closed.join(', ')}. Call \`init\` for the repairs, then report with \`capability_report\`, or waive the rules that need them.`);
      const seq = tx.bump();
      s.stages[key] = { ...s.stages[key], status: 'served', served_seq: seq };
      tx.log({ event: 'stage_served', tool: 'stage_next', ids: [key], note: 'served; any earlier checkpoint is void' });
      return { key, state: structuredClone(s) };
    });
    if (r.complete) return 'Tier complete. There is no next stage.';
    const stage = cat().stageByKey.get(r.key);
    const stages = cat().tiers[0].stages;
    const st = G.statuses(r.state, con);
    const lines = [`Stage ${stages.indexOf(r.key) + 1} of ${stages.length}: ${r.key}. Write scope: ${stage.write_scope}. Developer stop: ${stage.developer_stop ? 'yes' : 'no'}.`, '', text(stage.instructions) ?? `(instruction text ${stage.instructions} missing)`];
    lines.push('', 'Produces:', ...stage.produces.map((p) => `- ${p}`), '', `Stage report columns: ${stage.reports.join(', ')}.`);
    if (stage.required_files?.length) lines.push(`Required files: ${stage.required_files.join(', ')}.`);
    if (stage.receives.length) {
      lines.push('', 'Checkpoints received:');
      for (const k of stage.receives) {
        const cp = r.state.stages[k]?.checkpoint;
        lines.push(cp ? out.fence([cp.summary, ...cp.lines].join('\n'), `checkpoint of ${k}`) : `- ${k}: no checkpoint recorded`);
      }
    }
    if (stage.procedures.length) lines.push('', 'Procedures (fetch one at a time with `procedure_get`):', ...stage.procedures.map((p) => `- ${p.key}: ${p.label}`));
    const due = cat().rules.filter((x) => x.stage === r.key);
    lines.push('', `Rules due in this stage (${due.length}):`, ...(due.length ? due.map((x) => ruleLine(x, st.get(x.id))) : ['- none']));
    return lines.join('\n');
  },
};

T.procedure_get = {
  description: "Serve one procedure body from the current stage's index, or one agent brief by key.",
  input: { key: { type: 'string', required: true, desc: "A procedure key from the current stage's index, or an agent brief key such as warden-verifier" } },
  run(ctx, a, out) {
    const { state } = out.read();
    const stage = state.tier?.status === 'live' ? cat().stageByKey.get(state.current_stage) : null;
    const inIndex = stage?.procedures.some((p) => p.key === a.key);
    if (inIndex) {
      const body = procedure(a.key);
      if (!body) refuse(`The body of procedure "${a.key}" is not in this package. Update the Warden package.`);
      return body;
    }
    const b = brief(a.key);
    if (b) return b;
    refuse(`"${a.key}" is not in the current stage's procedure index (${stage ? stage.procedures.map((p) => p.key).join(', ') || 'empty' : 'no stage is current'}) and is not an agent brief key.`);
  },
};

T.rule_list = {
  description: 'List rules with status, intent, proof and capabilities. Optional filters.',
  input: {
    stage: { type: 'string', desc: 'Stage key' },
    domain: { type: 'string', desc: 'Domain key' },
    level: { type: 'string', desc: 'must, should or could' },
    status: { type: 'string', desc: 'open, proven, stale, waived or not_applicable' },
  },
  run(ctx, a, out) {
    const { state, con } = out.read();
    const st = G.statuses(state, con);
    const rules = cat().rules.filter((r) => (!a.stage || r.stage === a.stage) && (!a.domain || r.domain === a.domain) && (!a.level || r.level === a.level) && (!a.status || st.get(r.id) === a.status));
    return [`${rules.length} rules:`, ...rules.map((r) => ruleLine(r, st.get(r.id)) + ` Stage: ${r.stage}.`)].join('\n');
  },
};

T.pick_resolve = {
  description: 'Compute one pick per domain from the interview facts.',
  input: PICK_INPUTS,
  run(_ctx, a) {
    return pickResolve(a);
  },
};

T.checkpoint_record = {
  description: "Record the current stage's checkpoint: a summary and the raw lines that prove it.",
  input: {
    summary: { type: 'string', required: true, desc: 'What was done, in your words' },
    lines: { type: 'array', required: true, items: { type: 'string' }, desc: 'Raw lines that prove the summary: commands, output lines, file and line references. At most 40 lines and 4,000 characters unless refs are given' },
    refs: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, hash: { type: 'string' } }, required: ['path'] }, desc: 'Large logs saved in .warden/evidence/' },
  },
  run(ctx, a) {
    if (typeof a.summary !== 'string' || !a.summary.trim()) refuse('A summary is required.');
    checkLines(a.lines, a.refs, 'checkpoint_record');
    const refs = checkRefs(ctx.root, a.refs);
    return ctx.store.transact((tx) => {
      const s = tx.state;
      requireLiveTier(s);
      const key = s.current_stage;
      if (s.stages[key]?.status !== 'served') refuse(`Stage ${key} was never served. Call \`stage_next\` and do the stage first.`);
      const seq = tx.bump();
      s.stages[key] = { ...s.stages[key], checkpoint_seq: seq, checkpoint: { summary: a.summary, lines: a.lines, ...(refs ? { refs } : {}) } };
      tx.log({ event: 'checkpoint', tool: 'checkpoint_record', ids: [key], note: a.summary.slice(0, 200) });
      return `Checkpoint for ${key} recorded at sequence ${seq}.`;
    });
  },
};

T.stage_complete = {
  description: 'Complete the current stage. Refused while any condition of the stage is unmet.',
  input: {},
  run(ctx, _a, out) {
    const con = readConstitution(ctx.root);
    return ctx.store.transact((tx) => {
      const s = tx.state;
      requireLiveTier(s);
      const key = s.current_stage;
      const stage = cat().stageByKey.get(key);
      const rec = s.stages[key] ?? {};
      const fails = [];
      if (rec.status !== 'served') fails.push(`stage ${key} was never served (call \`stage_next\`)`);
      else if (rec.checkpoint_seq == null) fails.push(`stage ${key} has no checkpoint (call \`checkpoint_record\`)`);
      else if (rec.checkpoint_seq < rec.served_seq) fails.push(`the checkpoint of ${key} (sequence ${rec.checkpoint_seq}) is older than its latest serve (sequence ${rec.served_seq}); record a new one`);
      const st = G.statuses(s, con);
      for (const r of cat().rules) if (r.stage === key && r.level === 'must' && G.isOpen(st.get(r.id))) fails.push(`MUST rule ${r.id} is ${st.get(r.id)}`);
      for (const f of stage.required_files ?? []) if (!existsSync(join(ctx.root, f))) fails.push(`required file ${f} does not exist`);
      if (key === 'constitution') fails.push(...constitutionGaps(con).map((g) => `warden.md: ${g}`));
      if (key === 'verify')
        for (const r of cat().rules) {
          const rr = s.rules[r.id];
          if (r.level === 'must' && st.get(r.id) === 'proven' && rr?.evidence?.by === 'agent' && !(rr.evidence.reverified_seq > rec.served_seq))
            fails.push(`MUST rule ${r.id} has no second proof since this stage was served`);
        }
      if (fails.length) refuse(`Stage ${key} cannot complete:\n${fails.map((f) => `- ${f}`).join('\n')}`);
      const seq = tx.bump();
      s.stages[key] = { ...rec, status: 'complete', completed_seq: seq };
      const stages = cat().tiers.find((t) => t.key === s.tier.key).stages;
      const next = stages[stages.indexOf(key) + 1];
      if (next) s.current_stage = next;
      else {
        s.tier.status = 'complete';
        delete s.current_stage;
      }
      const could = cat().rules.filter((r) => r.stage === key && r.level === 'could' && !s.could_shown.includes(r.id) && st.get(r.id) !== 'not_applicable');
      s.could_shown.push(...could.map((r) => r.id));
      tx.log({ event: 'stage_complete', tool: 'stage_complete', ids: [key], note: next ? `next ${next}` : 'tier complete' });
      const lines = [`Stage ${key} complete.`, next ? `Next stage: ${next}. Call \`stage_next\`.` : 'The tier is complete.'];
      if (could.length) lines.push('', 'COULD rules worth knowing about (shown once):', ...could.map((r) => `- ${r.id} ${r.title}: ${r.intent}`));
      return lines.join('\n');
    });
  },
};

export const TOOLS = T;

// ---------- the envelope ----------

function jsonSchema(input) {
  const properties = {};
  const required = [];
  for (const [k, v] of Object.entries(input)) {
    const { required: req, desc, ...rest } = v;
    properties[k] = { ...rest, ...(desc ? { description: desc } : {}) };
    if (req) required.push(k);
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false };
}

export const toolList = () => Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: jsonSchema(t.input) }));

// Run one tool and wrap its reply. Returns { text, isError }.
export async function callTool(ctx, name, args = {}) {
  const token = G.newToken();
  const out = {
    token,
    fence: (t, src) => G.fence(t, src, token),
    read() {
      const local = ctx.store ? ctx.store.readLocal() : { capabilities: {}, session: {}, nags: {}, grants: [] };
      const con = ctx.root ? readConstitution(ctx.root) : null;
      try {
        return { state: ctx.store.readState(), local, con };
      } catch (e) {
        if (e instanceof StateError) return { state: { seq: 0, stages: {}, rules: {}, owed: [], could_shown: [] }, local, con, stateError: e.message };
        throw e;
      }
    },
  };
  const tool = TOOLS[name];
  let body;
  let isError = false;
  try {
    if (!tool) refuse(`Unknown tool "${name}". Tools: ${Object.keys(TOOLS).join(', ')}.`);
    if (!ctx.root && !tool.outsideRepo) refuse('not a git repository. Warden serves only a git work tree; run `git init` or start the agent inside the repository. `doctor` and `init` still work.');
    if (args == null || typeof args !== 'object' || Array.isArray(args)) refuse('Tool input must be an object.');
    const accepted = Object.keys(tool.input);
    const unknown = Object.keys(args).filter((k) => !accepted.includes(k));
    if (unknown.length) refuse(`Unknown input ${unknown.map((k) => `"${k}"`).join(', ')}. Accepted inputs: ${accepted.length ? accepted.join(', ') : 'none'}.`);
    const missing = accepted.filter((k) => tool.input[k].required && args[k] == null);
    if (missing.length) refuse(`Missing input: ${missing.join(', ')}. ${missing.map((k) => `${k}: ${tool.input[k].desc ?? tool.input[k].type}`).join(' ')}`);
    const hit = G.scanInput(args);
    if (hit) refuse(`The input field "${hit.field}" matches a credential pattern (${hit.cls}). Nothing was stored. Remove the value and refer to the credential by its variable name.`);
    body = await tool.run(ctx, args, out);
  } catch (e) {
    if (e instanceof Refusal || e instanceof StateError) {
      body = `Refused: ${e.message}`;
      isError = true;
    } else throw e;
  }
  // Re-orientation line and due line.
  let head = 'Warden: no tier started.';
  let due = '';
  if (ctx.root) {
    const { state, local, con, stateError } = out.read();
    if (stateError) head = 'Warden: the state file does not parse; see `doctor`.';
    else {
      head = G.reorientation(state, con);
      const nags = G.dueNags(state, local, con);
      if (nags.length) {
        const shown = nags.slice(0, 3);
        if (ctx.store.exists()) {
          const sid = session(ctx);
          ctx.store.transact((tx) => {
            if (G.countShown(tx.local, shown, sid)) tx.touchLocal();
          });
        }
        due = `Due: ${shown.map((n) => G.nagLine(n, token)).join('; ')}` + (nags.length > 3 ? `; and ${nags.length - 3} more (see \`doctor\`).` : '.');
      }
    }
  }
  return { text: [head, '', body, ...(due ? ['', due] : [])].join('\n'), isError };
}

export { packageVersion };
