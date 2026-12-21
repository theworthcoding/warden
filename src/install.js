// The `install` subcommand: writes the portable core into a repository for agents without an adapter
// (PRD.md section 19): the skills into .agents/skills/, one marked block in AGENTS.md, and the MCP entry printed.
import { existsSync, readFileSync, writeFileSync, readdirSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_ROOT, text, packageVersion } from './catalog.js';
import { findRepo } from './store.js';

const START = '<!-- warden:start -->';
const END = '<!-- warden:end -->';
// WARDEN_SKILLS_DIR exists only so tests can use fixture skills.
const skillsDir = () => process.env.WARDEN_SKILLS_DIR ?? join(PKG_ROOT, 'skills');

export function block() {
  return `${START}\n## Warden\n\n${text('using-warden/short').trim()}\n${END}`;
}

// Replace the marked block, or append one. Text outside the markers is never touched.
export function upsertBlock(md) {
  const b = block();
  const i = md.indexOf(START);
  const j = md.indexOf(END);
  if (i !== -1 && j > i) return md.slice(0, i) + b + md.slice(j + END.length);
  return (md.trim() ? md.replace(/\s*$/, '\n\n') : '') + b + '\n';
}

export async function run(args) {
  if (args.length) {
    process.stderr.write('Usage: warden install\nRun it inside the repository. It copies the skills to .agents/skills/, adds the Warden block to AGENTS.md and prints the MCP entry to add.\n');
    return 2;
  }
  const root = findRepo(process.cwd());
  if (!root) {
    process.stderr.write('warden install: not a git repository. Run it inside the project repository (git init first if it is new).\n');
    return 1;
  }
  const src = skillsDir();
  const names = existsSync(src) ? readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  const dest = join(root, '.agents', 'skills');
  mkdirSync(dest, { recursive: true });
  for (const n of names) {
    rmSync(join(dest, n), { recursive: true, force: true });
    cpSync(join(src, n), join(dest, n), { recursive: true });
  }
  const agents = join(root, 'AGENTS.md');
  writeFileSync(agents, upsertBlock(existsSync(agents) ? readFileSync(agents, 'utf8') : ''));
  const entry = { mcpServers: { warden: { command: 'npx', args: ['-y', `@theworthcoding/warden@${packageVersion()}`, 'mcp'] } } };
  process.stdout.write(
    `Copied ${names.length} skills to .agents/skills/${names.length ? `: ${names.join(', ')}` : ''}.\n` +
      'Added the Warden block to AGENTS.md.\n\n' +
      "Add this MCP server entry to your agent's MCP configuration:\n" +
      JSON.stringify(entry, null, 2) +
      '\n',
  );
  return 0;
}
