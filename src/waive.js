// The `waive` subcommand: the developer's attested waiver from their own terminal (specs/mcp-server.md section 8.5).
// The hook shim denies an agent running it, so a waiver stored here is attested `terminal`.
import { findRepo, Store, StateError } from './store.js';
import { Refusal } from './gate.js';
import { storeWaivers, checkReason, waiverTargets } from './tools.js';

const USAGE = 'Usage: warden waive <rule id or domain key> "<your reason>" [--revisit YYYY-MM-DD]\n' +
  'Run it yourself in your own terminal; it records that you, not the agent, waived the rule.\n';

export async function run(args) {
  const rest = [...args];
  let revisit;
  const i = rest.indexOf('--revisit');
  if (i !== -1) [, revisit] = rest.splice(i, 2);
  const [target, ...words] = rest;
  const reason = words.join(' ').trim();
  if (!target || !reason || target === '--help' || target === '-h') {
    process.stderr.write(USAGE);
    return 2;
  }
  const root = findRepo(process.cwd());
  if (!root) {
    process.stderr.write('warden waive: not a git repository. Run it inside the project repository.\n');
    return 1;
  }
  const store = new Store(root);
  try {
    checkReason(reason);
    if (revisit && !/^\d{4}-\d{2}-\d{2}$/.test(revisit)) throw new Refusal('--revisit must be a date written YYYY-MM-DD.');
    const rules = waiverTargets(target);
    const rows = store.transact((tx) => storeWaivers(tx, root, rules, reason, 'terminal', revisit, 'waive'));
    process.stdout.write(`Waived ${rules.map((r) => r.id).join(', ')} (attested: terminal).\n` + (rows.length ? `Rows appended to warden.md:\n${rows.join('\n')}\n` : 'warden.md does not exist yet; the waiver is in .warden/state.json.\n'));
    return 0;
  } catch (e) {
    if (e instanceof Refusal || e instanceof StateError) {
      process.stderr.write(`warden waive: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
}
