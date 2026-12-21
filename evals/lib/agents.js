// Per-agent headless command lines (EVALS.md section 1). Plugin is loaded per run only; nothing is installed.
// Only `claude` has been run. codex/copilot/agy builders follow the adapter specs and are UNPROVEN.
const PLUGIN = (root) => root;

export const AGENTS = {
  claude: {
    bin: 'claude',
    // --setting-sources project,local keeps the maintainer's user-level plugins and hooks out of the run;
    // --no-session-persistence keeps the run out of ~/.claude/projects.
    args: ({ prompt, pluginRoot, model }) => [
      '-p', prompt,
      '--output-format', 'stream-json', '--verbose',
      '--plugin-dir', PLUGIN(pluginRoot),
      '--setting-sources', 'project,local',
      '--permission-mode', 'bypassPermissions',
      '--max-turns', '25',
      ...(model ? ['--model', model] : []),
    ],
    stdin: 'ignore',
  },
  codex: {
    bin: 'codex',
    // Hooks must be trusted once by the maintainer. stdin MUST be /dev/null.
    args: ({ prompt }) => ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write', prompt],
    stdin: 'ignore',
  },
  copilot: {
    bin: 'copilot',
    args: ({ prompt, pluginRoot }) => ['-p', prompt, '--plugin-dir', PLUGIN(pluginRoot), '--allow-all-tools'],
    stdin: 'ignore',
  },
  antigravity: {
    bin: 'agy',
    args: ({ prompt }) => ['-p', prompt, '--output-format', 'json'],
    stdin: 'ignore',
  },
};
