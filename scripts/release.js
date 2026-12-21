import { readFileSync, writeFileSync } from 'node:fs';

const [version, ...extra] = process.argv.slice(2);
const number = '(?:0|[1-9][0-9]*)';
const identifier = '(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)';
const build = '[0-9A-Za-z-]+';
const semver = new RegExp(`^${number}\\.${number}\\.${number}` +
  `(?:-${identifier}(?:\\.${identifier})*)?(?:\\+${build}(?:\\.${build})*)?$`);
if (!version || version.trim() !== version || !semver.test(version) || extra.length) {
  console.error('Usage: node scripts/release.js <semver>');
  process.exit(2);
}

const manifests = ['package.json', 'plugin.json', '.claude-plugin/plugin.json', '.antigravity-plugin/plugin.json'];
const pinnedFiles = ['mcp.json', 'mcp_config.json', 'hooks.json', 'hooks/codex.json', 'com.github.copilot/hooks/hooks.json'];
const root = new URL('../', import.meta.url);
const updates = new Map();

for (const path of manifests) {
  const file = new URL(path, root);
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof manifest.version !== 'string') throw new Error(`${path} has no version field`);
  manifest.version = version;
  updates.set(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

// Claude runs the bundled entry points directly. Other adapters pin the npm package.
for (const path of pinnedFiles) {
  const file = new URL(path, root);
  const source = readFileSync(file, 'utf8');
  const pin = /(@theworthcoding\/warden@)[^\s"]+/g;
  if (!source.match(pin)) throw new Error(`${path} has no Warden package pin`);
  updates.set(file, source.replace(pin, (_, prefix) => `${prefix}${version}`));
}

for (const [file, updated] of updates) writeFileSync(file, updated);
console.log(`Set Warden to ${version} in ${updates.size} files.`);
