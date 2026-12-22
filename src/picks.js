// `pick_resolve`: one pick per domain from the interview facts (VENDORS.md section 4; payments: section 4.8).
// Conditions written in prose (for example "the front end is React") are returned for the agent to apply;
// only the payment table is computed here, because its conditions are data.
import { catalog } from './catalog.js';
import { Refusal } from './gate.js';

const SELLS = ['subscription', 'one-time', 'services', 'nothing yet'];
const BUYERS = ['multi_country', 'inside_seller_country', 'outside_seller_country', 'both', 'businesses', 'mostly_home_market'];

export const PICK_INPUTS = {
  sells: { type: 'string', required: true, desc: `What is sold: ${SELLS.join(', ')}` },
  customers: { type: 'string', required: true, desc: 'Who buys: consumers, businesses or both, and their regions' },
  seller_country: { type: 'string', required: true, desc: "The seller's country as a two-letter code, for example IN or US" },
  data_region: { type: 'string', required: true, desc: 'us or eu' },
  stack: { type: 'string', required: true, desc: 'The confirmed stack: framework and language' },
  budget: { type: 'string', required: true, desc: 'Monthly ceiling before revenue' },
  buyers: { type: 'string', desc: `Where buyers are, when something is sold: ${BUYERS.join(', ')}` },
  goods: { type: 'string', desc: 'digital or physical, when a subscription or one-time product is sold' },
};

class MissingFact extends Error {}

// yes | no | unknown: is `code` in the payment table's country set `set`?
function inCountrySet(set, code, sets, specific) {
  if (set === 'any') return 'yes';
  if (/^[A-Z]{2}$/.test(set)) return set === code ? 'yes' : 'no';
  if (specific.has(code)) return 'no'; // a country with its own rows is handled there (for example India)
  const s = sets[set];
  if (!s) return 'unknown';
  const excluded = (s.excludes ?? []).map((name) => inCountrySet(name, code, sets, specific));
  if (excluded.includes('yes')) return 'no';
  if (s.codes?.includes(code) || (s.includes && inCountrySet(s.includes, code, sets, specific) === 'yes'))
    return excluded.includes('unknown') ? 'unknown' : 'yes';
  return s.complete ? 'no' : 'unknown';
}

export function resolvePayments(f) {
  const pay = catalog().picks.payments;
  const rows = pay.condition_rows;
  const specific = new Set(rows.map((r) => r.seller_country).filter((c) => /^[A-Z]{2}$/.test(c)));
  const code = f.seller_country.toUpperCase();
  const hits = [];
  for (const row of rows) {
    if (row.on_request) continue;
    if (row.sells !== 'any' && !row.sells.includes(f.sells)) continue;
    if (row.goods) {
      if (!f.goods) throw new MissingFact('goods (digital or physical): the payment table depends on it when a product is sold');
      if (row.goods !== f.goods) continue;
    }
    if (row.buyers !== 'any') {
      if (!f.buyers) throw new MissingFact(`buyers (${BUYERS.join(', ')}): the payment table depends on it when something is sold`);
      if (row.buyers !== f.buyers) continue;
    }
    const c = inCountrySet(row.seller_country, code, pay.country_sets, specific);
    if (c === 'no') continue;
    hits.push({ row, confirm: c === 'unknown' ? pay.country_sets[row.seller_country]?.note ?? `confirm that seller country ${code} is in "${row.seller_country_text}"` : null });
    if (c === 'yes') break;
  }
  const onRequest = rows.filter((r) => r.on_request && inCountrySet(r.seller_country, code, pay.country_sets, specific) === 'yes');
  const useStripeCheckout = !hits.length && (f.sells === 'subscription' || f.sells === 'one-time') &&
    f.goods === 'digital' && inCountrySet('stripe', code, pay.country_sets, specific) === 'yes';
  return { hits, onRequest, useStripeCheckout, fallback: pay.options.filter((o) => o.kind === 'fallback') };
}

const money = (o) => `cost now: ${o.cost_now}; first paid step: ${o.first_paid_step}; growth trigger: ${o.growth_trigger}; exit path: ${o.exit_path}; capabilities: ${o.capabilities?.join(', ') || 'none'}; gotchas sheets: ${o.vendor_keys?.join(', ') || 'none (a practice)'}`;

export function pickResolve(f) {
  if (!SELLS.includes(f.sells)) return refuseMissing(`sells must be one of: ${SELLS.join(', ')}`);
  if (f.buyers && !BUYERS.includes(f.buyers)) return refuseMissing(`buyers must be one of: ${BUYERS.join(', ')}`);
  if (f.goods && !['digital', 'physical'].includes(f.goods)) return refuseMissing('goods must be digital or physical');
  const lines = [`Facts used: sells ${f.sells}; customers ${f.customers}; seller country ${f.seller_country}; data region ${f.data_region}; stack ${f.stack}; budget ${f.budget}${f.buyers ? `; buyers ${f.buyers}` : ''}${f.goods ? `; goods ${f.goods}` : ''}.`, ''];
  const picks = catalog().picks;
  for (const [domain, d] of Object.entries(picks)) {
    if (domain === 'payments') continue;
    const blessed = d.options.filter((o) => o.kind === 'blessed');
    const others = d.options.filter((o) => o.kind !== 'blessed');
    lines.push(`## ${domain}`);
    for (const o of blessed) lines.push(`- Pick (blessed): ${o.name}. Chosen when: ${o.when}. ${money(o)}.`);
    for (const o of others) lines.push(`- ${o.kind === 'move_out' ? 'Move-out target' : 'Fallback'}: ${o.name}, when ${o.when}. ${money(o)}.`);
    lines.push('');
  }
  lines.push('## payments');
  const pay = picks.payments;
  try {
    const { hits, onRequest, useStripeCheckout, fallback } = resolvePayments(f);
    if (useStripeCheckout) {
      lines.push(`- Pick: ${pay.digital_default}. Stripe serves the seller's country (${f.seller_country}).`);
      lines.push(`  - ${money(pay.options.find((o) => o.id === 'stripe'))}.`);
    } else if (!hits.length) lines.push(`- No condition row fits. Fallback: ${fallback.map((o) => o.name).join(', ')}; ${pay.options.find((o) => o.id === 'paypal')?.when ?? ''}`);
    for (const [i, h] of hits.entries()) {
      const opts = h.row.options.map((id) => pay.options.find((o) => o.id === id));
      const head = i === 0 ? (h.confirm ? 'Conditional pick' : 'Pick') : 'If the country above is not eligible';
      lines.push(`- ${head} (condition row ${h.row.row}: seller ${h.row.seller_country_text}; sells ${h.row.sold_text}; buyers ${h.row.buyers_text}): ${h.row.pick_text}. Why: ${h.row.why}.` + (h.confirm ? ` Needs confirmation: ${h.confirm}.` : ''));
      for (const o of opts) lines.push(`  - ${o.name} (${o.kind}): ${money(o)}.`);
    }
    for (const r of onRequest) lines.push(`- On the developer's request: ${r.pick_text}. Why: ${r.why}.`);
    lines.push(`- Subscriptions: ${pay.subscriptions}`);
  } catch (e) {
    if (e instanceof MissingFact) return refuseMissing(e.message);
    throw e;
  }
  lines.push('', 'Before asking about a new cost, have the researcher read the vendor pricing page for the founder\'s country. Keep any acceptance already recorded for the same cost.');
  return lines.join('\n');
}

function refuseMissing(msg) {
  throw new Refusal(`A required fact is missing or invalid: ${msg}. Ask the developer, then call \`pick_resolve\` again.`);
}
