// Reading `warden.md` (specs/mcp-server.md section 10; PRD.md section 8).
// The server reads the Identity and Picks tables and appends rows to Waivers; it never rewrites other rows.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { catalog, findOption } from './catalog.js';

// The identity rows the server reads, by label.
export const IDENTITY_FACTS = {
  sells: 'Sells',
  customers: 'Customers',
  seller_country: 'Seller country',
  data_region: 'Data region',
  budget: 'Budget',
  production_branch: 'Production branch',
  deploy_command: 'Deploy command',
  production_url: 'Production URL',
  local_url: 'Local URL',
  health_path: 'Health path',
};

// Every identity row with its reader stage (PRD.md section 8.1), for the `init` skeleton.
export const IDENTITY_ROWS = [
  ['Product', 'handoff; every role agent brief'],
  ['Sells', 'constitution; product'],
  ['Customers', 'constitution; surface'],
  ['Seller country', 'constitution'],
  ['Data region', 'provision'],
  ['Budget', 'constitution; provision; deploy'],
  ['Stack', 'scaffold; every baseline stage'],
  ['Run command', 'scaffold; foundation; verify'],
  ['Test command', 'scaffold; foundation; verify'],
  ['Lint command', 'scaffold; foundation; verify'],
  ['Base branch', 'scaffold'],
  ['Production branch', 'deploy; the deploy gate'],
  ['Deploy command', 'deploy; the deploy gate'],
  ['Local URL', 'probes in foundation to verify'],
  ['Production URL', 'probes in foundation to verify'],
  ['Health path', 'foundation; operate'],
  ['Activation event', 'product; surface'],
  ['Alert channel', 'operate'],
  ['Commit rule', 'every stage from scaffold on'],
  ['Also read', 'every stage'],
];

export const PICK_COLUMNS = ['Domain', 'Pick', 'Kind', 'Reason', 'Cost now', 'First paid step', 'Exit path', 'Cost accepted on', 'Revisit'];
export const WAIVER_COLUMNS = ['Rule', 'Level', 'Reason', 'Date', 'Attested', 'Revisit'];

export function skeleton() {
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const sep = (n) => `|${'---|'.repeat(n)}`;
  return [
    '# warden.md',
    '',
    '## Identity',
    '',
    row(['Row', 'Value']),
    sep(2),
    ...IDENTITY_ROWS.map(([r]) => row([r, ''])),
    '',
    '## Picks',
    '',
    row(PICK_COLUMNS),
    sep(PICK_COLUMNS.length),
    '',
    '## Waivers',
    '',
    row(WAIVER_COLUMNS),
    sep(WAIVER_COLUMNS.length),
    '',
    '## What "proven" means here',
    '',
    '## House rules',
    '',
    '- Secret paths:',
    '',
    '## Extra services',
    '',
  ].join('\n');
}

const clean = (v) => v.replace(/`/g, '').trim();

function cells(line) {
  const parts = line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/);
  return parts.map((c) => clean(c.replace(/\\\|/g, '|')));
}

// Sections by level-two heading: lower-cased title -> lines.
function sections(md) {
  const out = {};
  let cur = null;
  for (const line of md.split('\n')) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      cur = h[1].toLowerCase();
      out[cur] = [];
    } else if (cur) out[cur].push(line);
  }
  return out;
}

// The first table in a section: header cells and data rows (lists of cells).
function table(lines) {
  if (!lines) return null;
  const rows = [];
  let started = false;
  for (const l of lines) {
    if (/^\s*\|/.test(l)) {
      started = true;
      rows.push(l);
    } else if (started && l.trim()) break;
  }
  if (rows.length < 2 || !/^[\s|:-]+$/.test(rows[1])) return null;
  return { header: cells(rows[0]).map((h) => h.toLowerCase()), rows: rows.slice(2).map(cells) };
}

// A pick carries a cost or a fee unless its cost-now text says it is free and names no fee.
export function costBearing(costNow) {
  const t = (costNow ?? '').trim();
  if (!t) return false;
  if (/percent|%|\bfee\b|per (sale|payment|transaction)/i.test(t)) return true;
  return !/^(0|none|free|n\/a|-|—)(\b|\s|:|;|,|$)/i.test(t);
}

export function hostOf(url) {
  if (!url) return null;
  try {
    return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

// Parse warden.md in `root`. Returns null when the file is absent.
export function readConstitution(root) {
  const path = join(root, 'warden.md');
  if (!existsSync(path)) return null;
  const md = readFileSync(path, 'utf8');
  const secs = sections(md);
  const problems = [];

  const facts = {};
  const identity = table(secs.identity);
  if (!identity) problems.push('the Identity table is missing or is not a markdown table');
  else {
    const byLabel = new Map(identity.rows.map((r) => [r[0]?.toLowerCase(), r[1] ?? '']));
    for (const [key, label] of Object.entries(IDENTITY_FACTS)) {
      const v = byLabel.get(label.toLowerCase());
      if (v) facts[key] = key === 'sells' ? v.toLowerCase() : v;
    }
  }
  const missing = Object.entries(IDENTITY_FACTS)
    .filter(([k]) => !facts[k])
    .map(([, label]) => label);

  const picks = {};
  const pt = table(secs.picks);
  if (pt) {
    const col = (name) => pt.header.indexOf(name.toLowerCase());
    const domainKeys = new Map(catalog().domains.flatMap((d) => [[d.key, d.key], [d.name.toLowerCase(), d.key]]));
    for (const r of pt.rows) {
      const domain = domainKeys.get((r[col('Domain')] ?? '').toLowerCase());
      if (!domain) continue;
      const pick = r[col('Pick')] ?? '';
      const kind = (r[col('Kind')] ?? '').toLowerCase();
      picks[domain] = {
        pick,
        kind,
        cost_now: r[col('Cost now')] ?? '',
        accepted: r[col('Cost accepted on')] ?? '',
        revisit: r[col('Revisit')] ?? '',
        option: kind === 'deferred' ? undefined : findOption(domain, pick),
      };
    }
  }

  const wt = table(secs.waivers);
  const waiverRows = wt ? wt.rows.map((r) => ({ rule: r[0], level: r[1], reason: r[2], date: r[3], attested: r[4], revisit: r[5] })) : [];

  const secretPaths = [];
  for (const l of secs['house rules'] ?? []) {
    const m = /secret paths\s*:\s*(.*)$/i.exec(l);
    if (m) secretPaths.push(...m[1].split(',').map(clean).filter(Boolean));
  }

  return {
    facts,
    missing,
    picks,
    hasPicksTable: Boolean(pt),
    waiverRows,
    secretPaths,
    problems,
    hosts: [hostOf(facts.production_url), hostOf(facts.local_url)].filter(Boolean),
  };
}

// Problems that stop the `constitution` stage from completing (specs/mcp-server.md section 8.2, item 6).
export function constitutionGaps(con) {
  if (!con) return ['warden.md does not exist'];
  const gaps = [...con.problems];
  for (const label of con.missing) gaps.push(`identity row "${label}" is missing or empty`);
  if (!con.hasPicksTable) gaps.push('the Picks table is missing');
  for (const [domain, p] of Object.entries(con.picks)) {
    if (p.kind === 'deferred' || !costBearing(p.cost_now)) continue;
    if (/^unconfirmed fee\b/i.test(p.cost_now)) {
      const date = new Date(p.revisit);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.revisit) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== p.revisit)
        gaps.push(`pick "${p.pick}" (${domain}) has an unconfirmed fee and needs a date (YYYY-MM-DD) in "Revisit"`);
    } else if (!/\d{4}-\d{2}-\d{2}/.test(p.accepted)) {
      gaps.push(`pick "${p.pick}" (${domain}) has a cost or fee and no acceptance date in "Cost accepted on". Ask for acceptance of the verified price, or agree to defer the pick or revisit an unconfirmed fee.`);
    }
  }
  return gaps;
}

const esc = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export const waiverRow = (w) => `| ${[w.rule, w.level, w.reason, w.date, w.attested, w.revisit ?? ''].map(esc).join(' | ')} |`;

// Insert the rendered rows into the Waivers table, creating it when absent.
export function withWaiverRows(md, rows) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^##\s+waivers\s*$/i.test(l));
  if (start === -1) {
    if (md && !md.endsWith('\n')) md += '\n';
    md += `\n## Waivers\n\n| ${WAIVER_COLUMNS.join(' | ')} |\n|${'---|'.repeat(WAIVER_COLUMNS.length)}\n${rows.join('\n')}\n`;
  } else {
    let end = start + 1;
    while (end < lines.length && !/^##\s/.test(lines[end])) end++;
    let lastTable = -1;
    for (let i = start + 1; i < end; i++) if (/^\s*\|/.test(lines[i])) lastTable = i;
    if (lastTable === -1) lines.splice(start + 1, 0, '', `| ${WAIVER_COLUMNS.join(' | ')} |`, `|${'---|'.repeat(WAIVER_COLUMNS.length)}`, ...rows);
    else lines.splice(lastTable + 1, 0, ...rows);
    md = lines.join('\n');
  }
  return md;
}
