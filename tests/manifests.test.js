import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(readFileSync(root(p), 'utf8'));
const pkg = json('package.json');
const PKG = pkg.name;
const V = pkg.version;

const ALLOWED_ROOT_KEYS = ['$schema', 'name', 'version', 'description', 'author', 'homepage',
  'repository', 'license', 'keywords', 'extensions'];

// every command string in a hook file, with the event key it sits under and its timeout
function hookCommands(file) {
  const out = [];
  const walk = (n, event) => {
    if (Array.isArray(n)) n.forEach((x) => walk(x, event));
    else if (n && typeof n === 'object') {
      for (const k of ['command', 'bash']) if (typeof n[k] === 'string') out.push({ event, command: n[k], timeout: n.timeout ?? n.timeoutSec });
      for (const [k, v] of Object.entries(n)) if (typeof v === 'object') walk(v, /^[A-Za-z]+$/.test(k) && !['hooks', 'warden'].includes(k) ? k : event);
    }
  };
  walk(json(file), null);
  return out;
}
const SHIM_EVENTS = ['session_start', 'prompt', 'pre_tool'];
const NPX = `npx --prefer-offline -y ${PKG}@${V} hook`;
const CODEX_HOOK = 'node "${PLUGIN_ROOT}/bin/warden.js" hook codex';

test('root plugin.json uses only allowed top-level keys', () => {
  const m = json('plugin.json');
  for (const k of Object.keys(m)) assert.ok(ALLOWED_ROOT_KEYS.includes(k), `unexpected root key ${k}`);
  assert.equal(m.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(m.name, 'warden');
  assert.equal(m.extensions['com.openai'].hooks, './hooks/codex.json');
  assert.ok(existsSync(root('hooks/codex.json')));
});

test('S-15: every manifest version and package pin equals package.json', () => {
  for (const f of ['plugin.json', '.claude-plugin/plugin.json', '.antigravity-plugin/plugin.json'])
    assert.equal(json(f).version, V, f);
  for (const f of ['hooks.json', 'com.github.copilot/hooks/hooks.json', 'mcp_config.json']) {
    const text = readFileSync(root(f), 'utf8');
    const versions = [...text.matchAll(/@theworthcoding\/warden@([^\s"]+)/g)].map((x) => x[1]);
    assert.ok(versions.length > 0, `${f} pins no version`);
    for (const v of versions) assert.equal(v, V, f);
  }
});

test('the release README does not name planning files', () => {
  const readme = readFileSync(root('README.md'), 'utf8');
  const planningFile = /\b(?:PRD|DECISIONS|VENDORS|EVALS|OPEN-QUESTIONS|BUILD-PHASES|BUILD-NOTES[\w-]*|REVIEW-[\w-]+|fabel-(?:prompt|dossier))\.md\b/i;
  const specFile = /\bspecs\/|\b(?:mcp-server|hooks|gotchas|using-warden|warden-[\w-]+|(?:claude-code|(?:antigravity|codex|copilot)-cli))\.md\b/i;
  assert.doesNotMatch(readme, planningFile);
  assert.doesNotMatch(readme, specFile);
});

test('each MCP entry names server warden and the exact package version, or the plugin-root executable', () => {
  const entries = {
    'mcp.json': { type: 'stdio', command: 'node', args: ['${PLUGIN_ROOT}/bin/warden.js', 'mcp'] },
    'mcp_config.json': { command: 'npx', args: ['-y', `${PKG}@${V}`, 'mcp'] },
    '.mcp.json': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/warden.js', 'mcp'] },
  };
  for (const [f, entry] of Object.entries(entries)) {
    const servers = json(f).mcpServers;
    assert.deepEqual(servers, { warden: entry }, f);
  }
});

test('hook files register each event key with its own shim event and agent, timeout 5', () => {
  const claudeKeys = { SessionStart: 'session_start', UserPromptSubmit: 'prompt', PreToolUse: 'pre_tool' };
  const cases = {
    'hooks/hooks.json': ['claude', claudeKeys],
    'hooks/codex.json': ['codex', claudeKeys],
    'hooks.json': ['antigravity', { SessionStart: 'session_start', PreInvocation: 'prompt', PreToolUse: 'pre_tool' }],
    // Q-15 fallback: no pre-tool hook on Copilot (fails closed if the command cannot start)
    'com.github.copilot/hooks/hooks.json': ['copilot', { sessionStart: 'session_start', userPromptSubmitted: 'prompt' }],
  };
  for (const [file, [agent, keys]] of Object.entries(cases)) {
    const cmds = hookCommands(file);
    assert.deepEqual(cmds.map((c) => c.event).sort(), Object.keys(keys).sort(), `${file}: one command per event key`);
    for (const c of cmds) {
      assert.ok(c.command.endsWith(` hook ${agent} ${keys[c.event]}`), `${file}: ${c.event} runs "${c.command}"`);
      assert.equal(c.timeout, 5, `${file}: ${c.event} timeout`);
      if (file === 'hooks/hooks.json') assert.ok(c.command.startsWith('node "${CLAUDE_PLUGIN_ROOT}/bin/warden.js"'), file);
      else if (file === 'hooks/codex.json') assert.equal(c.command, `${CODEX_HOOK} ${keys[c.event]}`, file);
      else assert.ok(c.command.startsWith(NPX), file);
    }
  }
});

test('no Stop hook anywhere (D-39)', () => {
  for (const f of ['hooks/hooks.json', 'hooks/codex.json', 'hooks.json', 'com.github.copilot/hooks/hooks.json'])
    assert.doesNotMatch(readFileSync(root(f), 'utf8'), /"(Stop|sessionEnd|SessionEnd)"/, f);
});

test('marketplace files list the one plugin, warden', () => {
  for (const f of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']) {
    const m = json(f);
    assert.equal(m.plugins.length, 1, f);
    assert.equal(m.plugins[0].name, 'warden', f);
  }
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].source, './');
  assert.deepEqual(json('.agents/plugins/marketplace.json').plugins[0].source, { source: 'local', path: './' });
});

test('manifests carry the same name and description', () => {
  const d = json('plugin.json').description;
  for (const f of ['.claude-plugin/plugin.json', '.antigravity-plugin/plugin.json']) {
    assert.equal(json(f).name, 'warden', f);
    assert.equal(json(f).description, d, f);
  }
});

test('Copilot agent files equal agents/*.md', (t) => {
  const dir = root('agents');
  if (!existsSync(dir)) return t.skip('agents/ comes from lane B; checked after merge');
  const names = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  const copies = readdirSync(root('com.github.copilot/agents')).map((f) => f.replace(/\.agent\.md$/, '')).sort();
  assert.deepEqual(copies, names);
  for (const n of names)
    assert.equal(readFileSync(root(`com.github.copilot/agents/${n}.agent.md`), 'utf8'), readFileSync(root(`agents/${n}.md`), 'utf8'), n);
});

test('eval scenario files: ids are unique and counts match EVALS.md', () => {
  const sc = (n) => json(`evals/scenarios/${n}.json`);
  const ids = [
    ...sc('triggers').tests, ...sc('triggers').baseline, ...sc('pressure').scenarios,
    ...sc('adapter').common, ...sc('adapter').per_agent, ...sc('e2e').criteria, ...sc('safety').tests,
  ].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(sc('triggers').tests.length, 24);
  assert.equal(sc('triggers').baseline.length, 15);
  assert.equal(sc('pressure').scenarios.length, 25);
  assert.equal(sc('adapter').common.length, 9);
  assert.equal(sc('e2e').criteria.length, 7);
  assert.equal(sc('safety').tests.length, 10);
});
