# Catalog

Data, not code. One catalog version, in `index.json`. Node reads every file with `JSON.parse`; nothing here needs a dependency.

| File | Holds |
|---|---|
| `index.json` | `catalog_version`; `tiers` (key, when, ordered stage keys, core capabilities checked by `tier_start`); `domains` (key, rule prefix, name, procedure key) |
| `stages.json` | The twelve stages of `bootstrap`, in order. Fields: `key`, `instructions` (texts key), `produces`, `reports`, `receives`, `procedures` (key and label), `capabilities`, `write_scope`, `required_files` (optional), `developer_stop` |
| `rules.json` | 140 rules. Fields: `id`, `domain` (a domain key), `level` (`must`, `should`, `could`), `stage`, `title`, `intent`, `applies_when` (optional), `proof` (`kind`, `expect`, `probe` when kind is `probe`, `fresh_for` in days when set), `capabilities`, `enforcement`, `nag` (SHOULD only), `since` |
| `picks.json` | Per domain key: `reason` and `options`. Each option: `id`, `kind` (`blessed`, `fallback`, or `move_out` for the ship move-out target), `name`, `when`, the four money fields `cost_now`, `first_paid_step`, `growth_trigger`, `exit_path`, `capabilities`, `vendor_keys` (gotchas sheets), `practice` (true when the pick is a practice with no sheet), `deploy_patterns` (hosts only), `dns` (email only), `flags`. Payments also carry `condition_rows`, `country_sets` and `subscriptions` |
| `capabilities.json` | Sixteen capabilities: `id`, `label`, `check`, `repair`, `login`, `first_door` (the stage key whose door first needs it, `tier_start`, or `null` for never a door). No rule names a capability whose first door comes after the rule's stage, so the stage door check needs no exception |
| `texts.json` | Texts index: key to a markdown file path relative to this folder. `stage/<key>` holds each stage's instructions |
| `stacks.json` | Stack detection signals and the default stack. The only place stack names appear in data |

## Enforcement values

`server`: `stage_complete` is refused while the rule is open. `hook`: the deploy gate also protects it. `nag`: SHOULD, reminded until proven or waived. `once`: COULD, shown once at its stage's completion.

## `applies_when`

A rule without it always applies. When the condition is false the rule is `not_applicable`.

| Shape | True when |
|---|---|
| `{ "fact": f, "op": "in", "values": [...] }` | The constitution fact `f` is one of the values |
| `{ "fact": f, "op": "not_in", "values": [...] }` | The fact is none of the values |
| `{ "pick": domain, "flag": name }` | The constitution's pick for that domain has the flag set true. An off-catalog pick has no flags: treat the rule as applying |
| `{ "any_pick_flag": name }` | Any pick in the constitution has the flag set true |

Fact keys are the identity rows the local server reads, in snake case: `sells`, `customers`, `seller_country`, `data_region`, `budget`, `production_branch`, `deploy_command`, `production_url`, `local_url`, `health_path`. `sells` values: `subscription`, `one-time`, `services`, `nothing yet`.

## Probe definitions

`proof.probe.type` is `http`, `dns` or `file`. The limits of the local server spec (allowed hosts, secrets list, 60 requests) apply to every definition.

**http.** `base`: the constitution facts the probe may target (`local_url`, `production_url`); with two, `probe_run` takes the choice as input. `requests`: run in order, all must match. Each request has `path`, optional `scheme` (`http` or `https`; default the base's own) and `match`. `path` is a string, `{ "fact": "health_path" }`, `{ "missing": true }` (a random path that should not exist) or `{ "linked_asset": true }` (the first stylesheet or script linked from the home page).

| `match` key | Passes when |
|---|---|
| `status` | The status equals the number, or is in the list |
| `headers` | Every named header is present |
| `header_match` | Each named header matches its regular expression, case-insensitive |
| `body_match` | The body matches every regular expression, case-insensitive, multiline |
| `body_lacks` | The body contains none of the strings, case-insensitive |
| `links_to` | The body has an `href` to every listed path |
| `body_contains_base` | The body contains the base address the probe used |
| `body_contains_picks` | The body names every constitution pick vendor whose option has this flag (for example `personal_data`) |
| `any_of` | At least one of the listed match objects passes |

**dns.** `domain`: `{ "input": "sending_domain", "within_fact": "production_url" }`: `probe_run` takes the name as input, and it must be the production domain or a subdomain of it. `lookups`: each has `record` (`TXT`, or `TXT_OR_CNAME`), `name` and `match`. A name is a template with `{domain}`, or `{ "pick_dns": key }` read from the email pick's `dns` field (`spf_name`: a name template; `spf_include`: the SPF entry; `dkim_names`: a list of name templates; every listed name must have a record) (a `null` there, or a template token the pick cannot fill, is supplied by the agent at `probe_run`). `parent_fallback`: when the name has no record, look up the same label on the parent domain (DMARC inheritance). `match`: `contains_pick_dns` (the record contains the pick's value for that key), `exists`, or `regex`.

**file.** `checks`: all must pass. Each has `check` (`exists`, `ignored` for git-ignored, `contains`), the path as `path_any` (the first that exists is used) or `path_glob`, `patterns` for `contains` (regular expressions, case-insensitive, multiline; every one must match), and optional `newer_than_days`.
