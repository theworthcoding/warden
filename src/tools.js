// The local server's tools (specs/mcp-server.md section 7) and the reply envelope (section 6).
import { existsSync, readFileSync, writeFileSync, mkdirSync, realpathSync, lstatSync, statSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { catalog, text, procedure, brief, packageVersion } from './catalog.js';
import { Store, StateError, emptyLocal, findRepo } from './store.js';
import { readConstitution, constitutionGaps, skeleton, IDENTITY_ROWS, withWaiverRows, waiverRow } from './constitution.js';
import { runHttp, runDns, runFile } from './probe.js';
import { KEY_RE, SIGNAL_KINDS, index, loadSheet, merge, render, shippedDir, projectDir } from './gotchas.js';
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
  return { cwd, root, store: root ? new Store(root) : null, sessionId: null, startedAt: Date.now() };
}

function contextAt(ctx, dir) {
  if (typeof dir !== 'string' || !isAbsolute(dir)) refuse('"project_dir" must be an absolute path.');
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) refuse('"project_dir" must be an existing directory.');
  const root = findRepo(dir);
  if (root === ctx.root && root) return ctx;
  const existing = ctx.projects?.get(root);
  if (existing) return existing;
  const project = { cwd: dir, root, store: root ? new Store(root) : null, sessionId: null, startedAt: ctx.startedAt };
  // A client can call tools in multiple projects. Keep session state per repository.
  if (root) (ctx.projects ??= new Map()).set(root, project);
  return project;
}

// The session this server process belongs to: the hook's, when a hook marked one in the last two minutes,
// else a new one, set by this process's first tool call (specs/mcp-server.md section 5.5).
function session(ctx) {
  if (ctx.sessionId) return ctx.sessionId;
  if (!ctx.store?.exists()) return (ctx.sessionId = `mcp-${randomBytes(6).toString('hex')}`);
  return ctx.store.transact((tx) => {
    const l = tx.local;
    if (l.session.id && G.hookRan(l)) return (ctx.sessionId = l.session.id);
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
  if (!refs.length) return [];
  const base = join(root, '.warden', 'evidence');
  const realRoot = realpathSync(root);
  const extra = readConstitution(root)?.secretPaths;
  const outside = (from, to) => {
    const rel = relative(from, to);
    return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel);
  };
  return refs.map((r) => {
    const p = typeof r === 'string' ? r : r?.path;
    if (typeof p !== 'string') refuse('Each reference needs a "path" inside .warden/evidence/.');
    const abs = resolve(root, p);
    if (outside(base, abs)) refuse(`Reference "${p}" is not inside .warden/evidence/. Save the log there first.`);
    if (!existsSync(abs)) refuse(`Reference "${p}" does not exist. Save the log there first.`);
    const realBase = realpathSync(base);
    const real = realpathSync(abs);
    if (outside(realRoot, realBase)) refuse('The .warden/evidence/ directory resolves outside the repository.');
    if (outside(realRoot, real) || outside(realBase, real)) refuse(`Reference "${p}" is not inside .warden/evidence/: it links to a file outside it. Save the log there first.`);
    if (G.isSecretPath(relative(root, abs), extra) || G.isSecretPath(relative(realRoot, real), extra)) refuse(`Reference "${p}" is on the secrets list.`);
    const hash = 'sha256:' + createHash('sha256').update(readFileSync(real)).digest('hex');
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
      lines.push('Finding: not a git repository. The `doctor`, `init` and `ask` tools are available here. Ask before running `git init`.');
      lines.push('', 'Checks to run yourself, then report each with `capability_report`:');
      for (const c of caps) lines.push(`- ${c.id}: ${c.label}. Check: ${c.check}`);
      return lines.join('\n');
    }
    const { state, local, con, stateError, logSeq } = out.read();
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
      if (logSeq !== undefined && state.seq !== logSeq) findings.push(`State sequence ${state.seq} differs from the last logged sequence ${logSeq}: the state files may have been edited outside Warden.`);
    }
    const hookSeen = local.session.hook_seen;
    if (hookSeen) {
      if (!G.hookRan(local)) findings.push(`The hook shim has not run in the last two minutes (last ${local.session.hook_agent ?? 'agent'} at ${hookSeen}).`);
    } else {
      // Session-start hooks cannot log to a store that does not exist yet.
      const createdAt = lstatSync(ctx.store.dir, { throwIfNoEntry: false })?.birthtimeMs;
      if (createdAt > 0 && createdAt < Math.min(ctx.startedAt, Date.now() - G.HOOK_ACTIVE_MS)) {
        findings.push('No hook runs have been recorded in this repository. On an adapted agent, check its hooks (for Codex: trust the plugin hooks); other agents use the AGENTS.md block.');
      }
    }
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

const nonBlank = (value) => typeof value === 'string' && value.trim().length > 0;

T.ask = {
  description: 'Ask the founder one question in an agent-rendered picker. Include helpful options and let the founder type their own answer for open questions.',
  input: {
    question: { type: 'string', required: true },
    options: {
      type: 'array', required: true, minItems: 2, maxItems: 6,
      items: {
        type: 'object',
        properties: { label: { type: 'string' }, description: { type: 'string' } },
        required: ['label', 'description'],
        additionalProperties: false,
      },
    },
    recommended: { type: 'string', desc: 'The label of the option to put first and mark as recommended.' },
    allow_other: { type: 'boolean', default: true, desc: 'Let the founder type their own answer.' },
  },
  outsideRepo: true,
  async run(_ctx, { question, options, recommended, allow_other = true }, { elicit }) {
    if (!nonBlank(question)) refuse('"question" must be non-empty text.');
    if (!Array.isArray(options) || options.length < 2 || options.length > 6 ||
        options.some((o) => !nonBlank(o?.label) || !nonBlank(o?.description))) {
      refuse('"options" must have 2 to 6 options with non-empty labels and descriptions.');
    }
    const labels = new Set(options.map((o) => o.label));
    if (labels.size !== options.length) refuse('Option labels must be unique.');
    if (recommended !== undefined && !labels.has(recommended)) refuse('"recommended" must match an option label.');
    if (typeof allow_other !== 'boolean') refuse('"allow_other" must be a boolean.');
    if (!elicit) return 'This agent cannot show a picker. Ask in chat: one question, numbered options, recommended first, and a way to type an answer.';

    const ordered = recommended === undefined ? options : [
      options.find((o) => o.label === recommended),
      ...options.filter((o) => o.label !== recommended),
    ];
    const choices = ordered.map(({ label }) => ({ const: label, title: label === recommended ? `${label} (Recommended)` : label }));
    const message = [question, ...ordered.map((o, i) => `${choices[i].title}: ${o.description}`)].join('\n');
    const properties = {
      choice: { type: 'string', title: 'Choose one', oneOf: choices, enum: choices.map((c) => c.const), enumNames: choices.map((c) => c.title) },
    };
    if (allow_other) properties.other = { type: 'string', title: 'Or type your own answer' };
    const requestedSchema = { type: 'object', properties, ...(!allow_other && { required: ['choice'] }) };
    let answer;
    try {
      answer = await elicit({ mode: 'form', message, requestedSchema });
    } catch (e) {
      refuse(`Could not show the picker. ${e.message}`);
    }
    if (answer?.action === 'decline') return 'The founder declined to answer';
    if (answer?.action === 'cancel') return 'The founder cancelled';
    if (answer?.action === 'accept') {
      if (allow_other && nonBlank(answer.content?.other)) return `The founder typed: ${answer.content.other}`;
      if (labels.has(answer.content?.choice)) return `The founder chose: ${answer.content.choice}`;
    }
    refuse("The founder's answer did not match the picker.");
  },
};

T.init = {
  description: 'Read-only repair plan: for each failing check, the exact command or developer action, whether it is a login, and the check to re-run. Also the warden.md skeleton.',
  input: {},
  outsideRepo: true,
  run(ctx, _a, out) {
    const local = ctx.store ? ctx.store.readLocal() : { capabilities: {} };
    const lines = ['Repairs, one at a time; ask the developer before each and re-run its check after:'];
    if (!ctx.root) lines.push('- Not a git repository. Ask whether to run `git init` in the project folder or open the agent inside an existing repository. Re-run `doctor` once inside a repository.');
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
    if (a.confirmed !== true) refuse('The developer has not confirmed. Explain the setup and ask if they want to start. Once they agree and have chosen how often to pause for review, call again with confirmed true.');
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
    const { con } = out.read();
    const r = ctx.store.transact((tx) => {
      const s = tx.state;
      if (s.tier?.status === 'complete') return { complete: true };
      requireLiveTier(s);
      const key = s.current_stage;
      const closed = doorProblems(key, s, tx.local, con);
      if (closed.length) refuse(`The door of stage ${key} is closed. Capabilities not reported ok on this machine: ${closed.join(', ')}. Call \`init\` for the repairs, then report with \`capability_report\`. After a failed or blocked install, offer a verified alternative or ask whether the developer wants to waive the rules that need it and set a revisit date. A capability required by the stage itself still needs repair.`);
      const seq = tx.bump();
      s.stages[key] = { ...s.stages[key], status: 'served', served_seq: seq };
      tx.log({ event: 'stage_served', tool: 'stage_next', ids: [key], note: 'served; any earlier checkpoint is void' });
      return { key, state: structuredClone(s) };
    });
    if (r.complete) return 'Tier complete. There is no next stage.';
    const stage = cat().stageByKey.get(r.key);
    const stages = cat().tiers[0].stages;
    const st = G.statuses(r.state, con);
    const lines = [`Stage ${stages.indexOf(r.key) + 1} of ${stages.length}: ${r.key}. Write scope: ${stage.write_scope}. Developer stop: ${stage.developer_stop ? 'yes' : 'no'}.`,
      `Serve sequence (served_seq): ${r.state.stages[r.key].served_seq}.`, '', text(stage.instructions) ?? `(instruction text ${stage.instructions} missing)`];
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
    stage: { type: 'string', required: true, desc: 'The key of the stage this checkpoint is for: the stage `stage_next` served' },
    served_seq: { type: 'integer', required: true, desc: 'The serve sequence returned by `stage_next` for this checkpoint' },
    summary: { type: 'string', required: true, desc: 'What was done, in your words' },
    lines: { type: 'array', required: true, items: { type: 'string' }, desc: 'Raw lines that prove the summary: commands, output lines, file and line references. At most 40 lines and 4,000 characters unless refs are given' },
    refs: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, hash: { type: 'string' } }, required: ['path'] }, desc: 'Large logs saved in .warden/evidence/' },
  },
  run(ctx, a) {
    if (typeof a.summary !== 'string' || !a.summary.trim()) refuse('A summary is required.');
    if (!Number.isSafeInteger(a.served_seq) || a.served_seq < 1) refuse('"served_seq" must be the positive integer returned by `stage_next`.');
    checkLines(a.lines, a.refs, 'checkpoint_record');
    const refs = checkRefs(ctx.root, a.refs);
    return ctx.store.transact((tx) => {
      const s = tx.state;
      requireLiveTier(s);
      const key = s.current_stage;
      if (a.stage !== key) refuse(`Stage ${a.stage} is not the current stage; the current stage is ${key}. A checkpoint records only the current stage: call \`stage_next\` and do it first.`);
      if (s.stages[key]?.status !== 'served') refuse(`Stage ${key} was never served. Call \`stage_next\` and do the stage first.`);
      if (a.served_seq !== s.stages[key].served_seq)
        refuse(`Checkpoint for ${key} uses serve sequence ${a.served_seq}. Its latest serve is ${s.stages[key].served_seq}. Work from an older serve is stale. Call \`stage_next\` and review the stage before recording a new checkpoint.`);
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
      if (key === 'verify') {
        // A failed second proof reopens the rule (rule_reopen); an open earlier MUST rule must not ride through verify.
        const earlier = G.stagesBefore(s, 'verify');
        for (const r of cat().rules)
          if (r.level === 'must' && earlier.includes(r.stage) && G.isOpen(st.get(r.id))) fails.push(`MUST rule ${r.id} (stage ${r.stage}) is ${st.get(r.id)}: prove it again, or the developer waives it`);
        for (const r of cat().rules) {
          const rr = s.rules[r.id];
          if (r.level === 'must' && st.get(r.id) === 'proven' && rr?.evidence?.by === 'agent' && !(rr.evidence.reverified_seq > rec.served_seq))
            fails.push(`MUST rule ${r.id} has no second proof since this stage was served`);
        }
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

// ---------- evidence, waivers, owed list, catalog updates, gotchas (phase 3) ----------

function ruleOrRefuse(id) {
  const r = cat().ruleById.get(id);
  if (!r) refuse(`Rule "${id}" is not in the catalog. List rules with \`rule_list\`.`);
  return r;
}

function requireServed(state, rule) {
  const st = state.stages?.[rule.stage]?.status;
  if (st !== 'served' && st !== 'complete') refuse(`Rule ${rule.id} falls due in stage ${rule.stage}, which has not been served. Work the stages in order with \`stage_next\`.`);
}

// Store accepted evidence. In the verify stage, a second proof of a proven rule sets reverified_seq
// and keeps the first evidence (specs/mcp-server.md section 8.3).
function storeEvidence(tx, con, rule, ev, tool) {
  const s = tx.state;
  const rec = (s.rules[rule.id] ??= { status: 'open' });
  const before = G.ruleStatus(rule, rec, con);
  const seq = tx.bump();
  if (s.tier?.status === 'live' && s.current_stage === 'verify' && before === 'proven') {
    rec.evidence.reverified_seq = seq;
    rec.evidence.reverified_at = new Date().toISOString();
    tx.log({ event: 'reverified', tool, ids: [rule.id], note: ev.lines.slice(0, 3).join(' | ').slice(0, 300) });
    return `Rule ${rule.id} proven again (second proof at sequence ${seq}); the first evidence is kept.`;
  }
  s.rules[rule.id] = { status: 'proven', evidence: { ...ev, seq, at: new Date().toISOString() } };
  tx.log({ event: 'evidence', tool, ids: [rule.id], note: [ev.command, ...ev.lines.slice(0, 3)].filter(Boolean).join(' | ').slice(0, 300) });
  return `Rule ${rule.id} is now proven (evidence by ${ev.by}, sequence ${seq}).`;
}

T.probe_run = {
  description: "Run a rule's probe (http, dns or file) and record the result. On pass the rule is proven with evidence by the server.",
  input: {
    rule: { type: 'string', required: true, desc: 'Rule id whose proof kind is probe' },
    base: { type: 'string', desc: 'For http probes: local, production, or a URL on an allowed host. Default: local where the rule allows it' },
    name: { type: 'string', desc: 'For dns probes: the sending domain (the production domain, a subdomain or its parent)' },
    values: { type: 'object', desc: 'For dns probes: values the email pick does not list, for example { "dkim_names": ["s1._domainkey.{domain}"] }' },
  },
  async run(ctx, a, out) {
    const rule = ruleOrRefuse(a.rule);
    if (rule.proof.kind !== 'probe') refuse(`Rule ${rule.id} is proven by ${rule.proof.kind}, not by a probe. Record its evidence with \`evidence_record\`.`);
    const { state, con, stateError } = out.read();
    if (stateError) refuse(stateError);
    requireServed(state, rule);
    const p = rule.proof.probe;
    let result;
    if (p.type === 'http') {
      if (a.name || a.values) refuse('"name" and "values" apply to dns probes only.');
      result = await runHttp(p, con, a.base);
    } else if (p.type === 'dns') result = await runDns(p, con, a.name, a.values ?? {});
    else result = runFile(p, ctx.root, con?.secretPaths ?? []);
    // Probe output comes from outside (a response header, a DNS record): a credential in it is never stored or replayed.
    result.lines = result.lines.map((l) => {
      const cls = G.credentialClass(l);
      return cls ? `[line withheld: it matches a credential pattern (${cls})]` : l;
    });
    return ctx.store.transact((tx) => {
      if (!result.pass) {
        tx.log({ event: 'probe_failed', tool: 'probe_run', ids: [rule.id], note: result.lines.slice(0, 3).join(' | ').slice(0, 300) });
        return [`Probe for ${rule.id} FAILED. Expected: ${rule.proof.expect}.`, `Request: ${result.request}`, out.fence(result.lines.join('\n'), 'probe response')].join('\n');
      }
      const msg = storeEvidence(tx, con, rule, { kind: 'probe', by: 'server', command: result.request, lines: result.lines.slice(0, LINE_CAP) }, 'probe_run');
      return [`Probe for ${rule.id} passed.`, msg, `Request: ${result.request}`, out.fence(result.lines.join('\n'), 'probe response')].join('\n');
    });
  },
};

T.evidence_record = {
  description: 'Record agent-run (command, vendor) or developer-attested (attest) evidence for a rule.',
  input: {
    rule: { type: 'string', required: true, desc: 'Rule id' },
    command: { type: 'string', desc: 'The exact command or tool call that was run (command and vendor proofs)' },
    exit: { type: 'integer', desc: 'The exit code (command proofs)' },
    lines: { type: 'array', required: true, items: { type: 'string' }, desc: 'The output lines that matter: at most 40 lines and 4,000 characters unless a log reference is given' },
    log: { type: 'string', desc: 'Path of the full log inside .warden/evidence/' },
    question: { type: 'string', desc: 'For attest proofs: the question asked to the developer, word for word' },
    answer: { type: 'string', desc: "For attest proofs: the developer's answer" },
  },
  run(ctx, a) {
    const rule = ruleOrRefuse(a.rule);
    const kind = rule.proof.kind;
    if (kind === 'probe') refuse(`Rule ${rule.id} is proven by a probe the server runs. Call \`probe_run\` with ${rule.id}.`);
    checkLines(a.lines, a.log ? [a.log] : null, 'evidence_record');
    const refs = checkRefs(ctx.root, a.log ? [a.log] : null);
    const ev = { kind, lines: a.lines, ...(refs ? { ref: refs[0] } : {}) };
    if (kind === 'command') {
      if (!a.command) refuse(`A command proof needs "command": the exact command that was run. Expected: ${rule.proof.expect}.`);
      if (!Number.isInteger(a.exit)) refuse('A command proof needs "exit": the exit code.');
      if (a.exit !== 0) refuse(`Exit code ${a.exit} contradicts the proof "${rule.proof.expect}", which needs the command to succeed. Fix the cause and run it again; the rule stays open.`);
      Object.assign(ev, { by: 'agent', command: a.command, exit: a.exit });
    } else if (kind === 'vendor') {
      if (!a.command) refuse(`A vendor proof needs "command": the vendor command line call, MCP tool call or API request that returned the lines. Expected: ${rule.proof.expect}.`);
      Object.assign(ev, { by: 'agent', command: a.command, ...(Number.isInteger(a.exit) ? { exit: a.exit } : {}) });
    } else {
      if (!a.question) refuse('An attest proof needs "question": the question asked to the developer through the question interface, word for word.');
      if (!/^\s*yes\b/i.test(a.answer ?? '')) refuse(`An attest proof needs the developer's yes. ${a.answer ? 'The answer was not a yes; the rule stays open.' : 'Ask the question and pass the answer.'}`);
      Object.assign(ev, { by: 'developer', command: `asked: ${a.question}`, answer: a.answer });
    }
    const con = readConstitution(ctx.root);
    return ctx.store.transact((tx) => {
      requireServed(tx.state, rule);
      return storeEvidence(tx, con, rule, ev, 'evidence_record');
    });
  },
};

// Store a waiver on each rule (shared with the `waive` subcommand). Returns the rows appended to warden.md.
export function storeWaivers(tx, root, rules, reason, attested, revisit, tool) {
  checkReason(reason);
  const rows = [];
  const today = new Date().toISOString().slice(0, 10);
  const constitutionPath = join(root, 'warden.md');
  const constitution = lstatSync(constitutionPath, { throwIfNoEntry: false });
  if (constitution?.isSymbolicLink()) refuse('warden.md is a symbolic link. Replace it with the real file before recording the waiver.');
  for (const r of rules) {
    const seq = tx.bump();
    const prev = tx.state.rules[r.id] ?? {};
    tx.state.rules[r.id] = { ...(prev.evidence ? { evidence: prev.evidence } : {}), status: 'waived', waiver: { reason, attested, seq, ...(revisit ? { revisit } : {}) } };
    tx.log({ event: 'waiver', tool, ids: [r.id], note: `attested ${attested}: ${reason}` });
    if (constitution) rows.push(waiverRow({ rule: r.id, level: r.level.toUpperCase(), reason, date: today, attested, revisit }));
  }
  tx.waiver = { constitution: constitution ? withWaiverRows(readFileSync(constitutionPath, 'utf8'), rows) : undefined };
  return rows;
}

// What is wrong with a waiver reason, or null.
function reasonProblem(reason) {
  if (typeof reason !== 'string' || reason.trim().length < 15 || reason.trim().split(/\s+/).length < 3)
    return 'A waiver needs a written reason of at least 15 characters and three words, in the developer\'s words.';
  const cls = G.credentialClass(reason);
  if (cls) return `The waiver reason matches a credential pattern (${cls}). Nothing was stored. Write the reason without the value.`;
  return null;
}

export function checkReason(reason) {
  const p = reasonProblem(reason);
  if (p) refuse(p);
}

export function waiverTargets(target) {
  const rule = cat().ruleById.get(target);
  if (rule) return [rule];
  const domain = cat().domains.find((d) => d.key === target);
  if (domain) return cat().rules.filter((r) => r.domain === domain.key);
  refuse(`"${target}" is neither a rule id nor a domain key. Domains: ${cat().domains.map((d) => d.key).join(', ')}.`);
}

const GRANT_TTL_MS = 24 * 3600_000;

T.waiver_record = {
  description: 'Waive a rule or a whole domain with the developer\'s written reason. A MUST waiver needs the developer\'s typed `warden waive` line or the terminal `waive` subcommand.',
  input: {
    target: { type: 'string', required: true, desc: 'Rule id or domain key' },
    reason: { type: 'string', required: true, desc: "The developer's reason; a captured grant's reason replaces it" },
    revisit: { type: 'string', desc: 'Optional date (YYYY-MM-DD) when the waiver comes back as a nag' },
  },
  run(ctx, a, out) {
    checkReason(a.reason);
    if (a.revisit && !/^\d{4}-\d{2}-\d{2}$/.test(a.revisit)) refuse('"revisit" must be a date written YYYY-MM-DD.');
    const rules = waiverTargets(a.target);
    return ctx.store.transact((tx) => {
      const now = Date.now();
      const grants = tx.local.grants ?? [];
      const live = grants.filter((g) => now - Date.parse(g.at) < GRANT_TTL_MS);
      const grant = live.find((g) => g.target === a.target && !reasonProblem(g.reason)); // a malformed grant is never used
      if (live.length !== grants.length) {
        tx.local.grants = live;
        tx.touchLocal();
      }
      let reason = a.reason;
      let attested = 'no';
      if (grant) {
        reason = grant.reason;
        attested = 'hook';
        tx.local.grants = live.filter((g) => g !== grant);
        tx.touchLocal();
      } else if (rules.some((r) => r.level === 'must') && G.hookActive(tx.local)) {
        const musts = rules.filter((r) => r.level === 'must').map((r) => r.id);
        refuse(`${musts.join(', ')} ${musts.length > 1 ? 'are MUST rules' : 'is a MUST rule'}, and only the developer waives a MUST rule. Ask the developer to do one of these:\n` +
          `- type this line as their own message: warden waive ${a.target}: <their reason>\n` +
          `- or run in their own terminal: warden waive ${a.target} "<their reason>"\n` +
          'Then call `waiver_record` again.');
      }
      const rows = storeWaivers(tx, ctx.root, rules, reason, attested, a.revisit, 'waiver_record');
      const lines = [`Waived ${rules.map((r) => r.id).join(', ')} (attested: ${attested}). Reason: ${out.fence(reason, 'waiver reason')}`];
      if (attested === 'no' && rules.some((r) => r.level === 'must')) lines.push('No hook is active, so this MUST waiver is unattested: `doctor` lists it every session until the developer confirms it with the `waive` subcommand in their own terminal.');
      if (rows.length) lines.push('', 'Rows appended to the Waivers table in warden.md:', ...rows);
      return lines.join('\n');
    });
  },
};

T.rule_reopen = {
  description: 'Put a rule back to open, clearing its evidence or waiver.',
  input: { rule: { type: 'string', required: true, desc: 'Rule id' }, reason: { type: 'string', required: true, desc: 'Why it is reopened, for example a failed second proof' } },
  run(ctx, a) {
    const rule = ruleOrRefuse(a.rule);
    const con = readConstitution(ctx.root);
    return ctx.store.transact((tx) => {
      const st = G.ruleStatus(rule, tx.state.rules[rule.id], con);
      if (st === 'open') refuse(`Rule ${rule.id} is open already.`);
      if (st === 'not_applicable') refuse(`Rule ${rule.id} is not applicable to this project, so it cannot be reopened.`);
      tx.bump();
      tx.state.rules[rule.id] = { status: 'open' };
      tx.log({ event: 'reopen', tool: 'rule_reopen', ids: [rule.id], note: a.reason.slice(0, 300) });
      return `Rule ${rule.id} is open again (was ${st}).`;
    });
  },
};

T.owed_update = {
  description: 'Add an owed item, or mark one done with the lines that show it.',
  input: {
    action: { type: 'string', required: true, enum: ['add', 'done'], desc: 'add or done' },
    text: { type: 'string', desc: 'For add: what is owed, one line' },
    who: { type: 'string', enum: ['developer', 'agent'], desc: 'For add: developer or agent' },
    rule: { type: 'string', desc: 'For add: the rule it comes from' },
    trigger: { type: 'string', desc: 'For add: when it becomes due, for example "first paying customer"' },
    id: { type: 'string', desc: 'For done: the item id' },
    evidence: { type: 'array', items: { type: 'string' }, desc: 'For done: the lines that show it was done' },
  },
  run(ctx, a, out) {
    if (a.action !== 'add' && a.action !== 'done') refuse('"action" must be add or done.');
    const list = ctx.store.transact((tx) => {
      const s = tx.state;
      if (a.action === 'add') {
        if (!a.text) refuse('An owed item needs "text": what is owed, in one line.');
        if (!['developer', 'agent'].includes(a.who)) refuse('An owed item needs "who": developer or agent.');
        if (a.rule) ruleOrRefuse(a.rule);
        const n = Math.max(0, ...s.owed.map((o) => Number(/\d+$/.exec(o.id)?.[0] ?? 0))) + 1;
        tx.bump();
        s.owed.push({ id: `O-${n}`, text: a.text, who: a.who, ...(a.rule ? { rule: a.rule } : {}), ...(a.trigger ? { trigger: a.trigger } : {}), status: 'owed' });
        tx.log({ event: 'owed_add', tool: 'owed_update', ids: [`O-${n}`], note: a.text.slice(0, 300) });
      } else {
        const item = s.owed.find((o) => o.id === a.id);
        if (!item) refuse(`No owed item "${a.id}". Items: ${s.owed.map((o) => o.id).join(', ') || 'none'}.`);
        if (!Array.isArray(a.evidence) || !a.evidence.length) refuse('Marking an item done needs "evidence": the lines that show it was done.');
        checkLines(a.evidence, null, 'owed_update');
        tx.bump();
        Object.assign(item, { status: 'done', evidence: a.evidence });
        tx.log({ event: 'owed_done', tool: 'owed_update', ids: [item.id], note: a.evidence[0].slice(0, 300) });
      }
      return structuredClone(s.owed);
    });
    return ['Owed list:', ...(list.length ? list.map((o) => `- ${o.id} [${o.status}] (${o.who}${o.rule ? `, ${o.rule}` : ''}${o.trigger ? `, when: ${o.trigger}` : ''}): ${out.fence(o.text, 'the owed list')}`) : ['- empty'])].join('\n');
  },
};

const semver = (v) => String(v).split('.').map(Number);
const newer = (a, b) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

function catalogDiff(state) {
  const adopted = state.catalog_version;
  const added = cat().rules.filter((r) => !state.rules?.[r.id]);
  const changed = cat().rules.filter((r) => state.rules?.[r.id] && newer(r.since, adopted));
  const removed = Object.keys(state.rules ?? {}).filter((id) => !cat().ruleById.has(id));
  return { adopted, added, changed, removed };
}

T.catalog_update = {
  description: "Adopt a newer catalog: preview the rule changes, then adopt on the developer's yes.",
  input: { mode: { type: 'string', required: true, enum: ['preview', 'adopt'], desc: 'preview or adopt' } },
  run(ctx, a) {
    if (a.mode !== 'preview' && a.mode !== 'adopt') refuse('"mode" must be preview or adopt.');
    const sid = session(ctx);
    return ctx.store.transact((tx) => {
      const s = tx.state;
      if (!newer(cat().version, s.catalog_version)) refuse(`No newer catalog: the project has adopted ${s.catalog_version}, and this package carries ${cat().version}.`);
      const d = catalogDiff(s);
      const fmt = (rs) => rs.map((r) => `${r.id} (${r.level.toUpperCase()}, ${r.stage})`).join(', ') || 'none';
      if (a.mode === 'preview') {
        tx.local.catalog_preview = { session: sid, version: cat().version };
        tx.touchLocal();
        return [`Catalog ${d.adopted} -> ${cat().version}.`, `Added (become open): ${fmt(d.added)}.`, `Proof changed (proven ones become stale): ${fmt(d.changed)}.`, `Removed (kept in state, leave every list): ${d.removed.join(', ') || 'none'}.`, "Adopt only on the developer's yes: `catalog_update` mode adopt."].join('\n');
      }
      const pv = tx.local.catalog_preview;
      if (!pv || pv.session !== sid || pv.version !== cat().version) refuse('Call `catalog_update` with mode preview in this session first, show it to the developer, and adopt only on their yes.');
      tx.bump();
      for (const r of d.added) s.rules[r.id] = { status: 'open' };
      const staled = [];
      for (const r of d.changed) if (s.rules[r.id].status === 'proven') {
        s.rules[r.id].status = 'stale';
        staled.push(r.id);
      }
      s.catalog_version = cat().version;
      delete tx.local.catalog_preview;
      tx.touchLocal();
      tx.log({ event: 'catalog_adopt', tool: 'catalog_update', ids: [cat().version], note: `added ${d.added.length}, stale ${staled.length}, removed ${d.removed.length}` });
      return [`Adopted catalog ${cat().version}.`, `Now open: ${d.added.map((r) => r.id).join(', ') || 'none'}.`, `Now stale: ${staled.join(', ') || 'none'}.`, 'Completed stages stay complete; newly open MUST rules are delivered as nags.'].join('\n');
    });
  },
};

T.gotchas_get = {
  description: 'Read gotchas sheets: with no keys the index of vendors and signals; with keys the merged sheet per vendor. Read-only.',
  input: {
    keys: { type: 'array', items: { type: 'string' }, desc: 'Vendor keys, for example ["stripe", "resend"]' },
    all: { type: 'boolean', desc: 'With no keys: include every shipped sheet in the index' },
  },
  run(ctx, a) {
    const con = readConstitution(ctx.root);
    if (a.keys != null && !Array.isArray(a.keys)) refuse('"keys" must be a list of vendor keys.');
    for (const k of a.keys ?? []) if (typeof k !== 'string' || !KEY_RE.test(k)) refuse(`The key "${String(k).slice(0, 60)}" is not lower case letters, digits and hyphens.`);
    if (!a.keys?.length) {
      const idx = index(ctx.root, con, a.all === true);
      const lines = [];
      if (!con?.hasPicksTable) lines.push('warden.md has no Picks table yet; listing project sheets only' + (a.all ? ' and every shipped sheet' : '') + '.');
      lines.push(`Index (${idx.length}):`);
      for (const e of idx) lines.push(`- ${e.key} (${e.vendor}): ${e.picked ? 'pick' : 'not a pick'}; sheets: ${[e.shipped && 'shipped', e.project && 'project'].filter(Boolean).join(' and ') || 'none'}; ${e.entries} entries; signals: ${SIGNAL_KINDS.filter((k) => e.signals[k].length).map((k) => `${k} ${e.signals[k].join(', ')}`).join('; ') || 'none'}`);
      return lines.join('\n');
    }
    const found = [];
    const unknown = [];
    for (const key of a.keys) {
      const s = loadSheet(shippedDir(), key);
      const p = loadSheet(projectDir(ctx.root), key);
      if (!s && !p) unknown.push(key);
      else found.push(merge(key, s, p));
    }
    if (!found.length) refuse(`No shipped or project sheet for ${unknown.join(', ')}. Index keys: ${index(ctx.root, con, true).map((e) => e.key).join(', ') || 'none'}.`);
    if (ctx.store.exists()) {
      const sid = session(ctx);
      ctx.store.transact((tx) => {
        const l = tx.local;
        if (l.session.id !== sid) {
          l.session.id = sid;
          l.session.gotchas = {};
        }
        l.session.gotchas ??= {};
        for (const m of found) l.session.gotchas[m.key] = 'fetched';
        tx.touchLocal();
      });
    }
    return [...found.map(render), ...(unknown.length ? [`Unknown keys (no sheet): ${unknown.join(', ')}.`] : [])].join('\n\n');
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

const projectInput = { type: 'string', desc: 'Absolute path to the project directory. Defaults to the server working directory.' };
export const toolList = () => Object.entries(TOOLS).map(([name, t]) => ({
  name, description: t.description, inputSchema: jsonSchema({ ...t.input, project_dir: projectInput }),
}));

// Run one tool and wrap its reply. Returns { text, isError }.
export async function callTool(ctx, name, args = {}) {
  const token = G.newToken();
  const out = {
    token,
    elicit: ctx.elicit,
    fence: (t, src) => G.fence(t, src, token),
    read() {
      let local = emptyLocal();
      let con = null;
      const read = () => {
        local = ctx.store.readLocal();
        con = readConstitution(ctx.root);
        const state = ctx.store.readState();
        const logSeq = name === 'doctor' && existsSync(ctx.store.logPath) ? ctx.store.lastLoggedSeq() : undefined;
        return { state, local, con, logSeq };
      };
      try {
        return ctx.store.exists() ? ctx.store.withLock(read) : read();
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
    if (args == null || typeof args !== 'object' || Array.isArray(args)) refuse('Tool input must be an object.');
    if (Object.hasOwn(args, 'project_dir')) {
      const original = ctx;
      ctx = null;
      ctx = contextAt(original, args.project_dir);
    } else if (!ctx.root && ctx.cwd) {
      // The folder may have become a repository after this server started (git init in a blank folder).
      const root = findRepo(ctx.cwd);
      if (root) ctx = ctx.projects?.get(root) ?? Object.assign(ctx, { root, store: new Store(root) });
    }
    if (!ctx.root && !tool.outsideRepo) refuse('not a git repository. Warden serves only a git work tree. Ask before running `git init`, or start the agent inside an existing repository. `doctor`, `init` and `ask` still work.');
    const accepted = [...Object.keys(tool.input), 'project_dir'];
    const unknown = Object.keys(args).filter((k) => !accepted.includes(k));
    if (unknown.length) refuse(`Unknown input ${unknown.map((k) => `"${k}"`).join(', ')}. Accepted inputs: ${accepted.length ? accepted.join(', ') : 'none'}.`);
    const missing = Object.keys(tool.input).filter((k) => tool.input[k].required && args[k] == null);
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
  if (name === 'ask') return { text: body, isError };
  // Re-orientation line and due line.
  let head = 'Warden: no tier started.';
  let due = '';
  if (ctx?.root) {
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
