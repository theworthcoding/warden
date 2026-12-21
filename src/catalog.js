// The catalog is data [D1.1]. This module only reads it; nothing here branches on a stack's name.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const PKG_ROOT = fileURLToPath(new URL('..', import.meta.url));
const CAT = join(PKG_ROOT, 'catalog');
const json = (f) => JSON.parse(readFileSync(join(CAT, f), 'utf8'));

let cached;
export function catalog() {
  if (cached) return cached;
  const index = json('index.json');
  const stages = json('stages.json');
  const rules = json('rules.json');
  const capabilities = json('capabilities.json');
  cached = {
    version: index.catalog_version,
    tiers: index.tiers,
    domains: index.domains,
    stages,
    stageByKey: new Map(stages.map((s) => [s.key, s])),
    rules,
    ruleById: new Map(rules.map((r) => [r.id, r])),
    picks: json('picks.json'),
    capabilities,
    capById: new Map(capabilities.map((c) => [c.id, c])),
    texts: json('texts.json'),
  };
  return cached;
}

export const packageVersion = () => JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')).version;

// A text body by texts-index key, or null.
export function text(key) {
  const rel = catalog().texts[key];
  if (!rel) return null;
  const p = join(CAT, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

// Agent briefs: other lanes add files under catalog/texts/briefs/ without editing texts.json.
export function brief(key) {
  const name = key.replace(/^brief\//, '');
  if (!/^[a-z0-9-]+$/.test(name)) return null;
  const p = join(CAT, 'texts', 'briefs', `${name}.md`);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

// Domain procedures: the texts index first, then the baseline skill's domain file.
export function procedure(key) {
  if (!/^[a-z0-9-]+$/.test(key)) return null;
  const fromIndex = text(`procedure/${key}`);
  if (fromIndex) return fromIndex;
  const p = join(PKG_ROOT, 'skills', 'warden-baseline', 'domains', `${key}.md`);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

// Find the catalog option a constitution pick names, by id or name, within its domain.
export function findOption(domain, pickText) {
  const d = catalog().picks[domain];
  if (!d || !pickText) return null;
  const t = pickText.trim().toLowerCase();
  const slug = t.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return d.options.find((o) => o.id === t || o.id === slug || o.name.toLowerCase() === t) ?? null;
}
