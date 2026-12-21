#!/usr/bin/env node
// Entry point: dispatches the four subcommands. `mcp` is the default.
const SUBCOMMANDS = ['mcp', 'hook', 'waive', 'install'];

const [name = 'mcp', ...args] = process.argv.slice(2);

if (!SUBCOMMANDS.includes(name)) {
  process.stderr.write(
    `Unknown subcommand: ${name}\nUsage: warden <${SUBCOMMANDS.join('|')}> [arguments]\n` +
      `  mcp      the local MCP server over stdio (default)\n` +
      `  hook     the hook shim, reads a hook payload on standard input\n` +
      `  waive    record an attested waiver from your own terminal\n` +
      `  install  write the portable core into this repository\n`,
  );
  process.exit(2);
}

const { run } = await import(`../src/${name}.js`);
process.exitCode = (await run(args)) ?? 0;
