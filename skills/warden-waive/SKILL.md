---
name: warden-waive
description: Use when the developer asks to skip, drop, postpone or waive a Warden rule or a whole domain, when a rule seems not to apply to this product, or when you notice yourself wanting to move on while a MUST rule is still open.
---

# Warden waive

How a rule is skipped on purpose. The developer decides and writes the reason. The agent explains the cost and records it. The agent never waives for itself.

## Hard gates

- **The reason is the developer's.** Never draft it, suggest wording or fill it in from context.
- **Do not propose a waiver to unblock yourself.** When stuck list three options: keep fixing, change the pick, waive. Recommend one of the first two when either is feasible.
- **The Waivers table is never edited by hand.** Only `waiver_record` appends to it. A row added by hand has no effect.
- **Command arguments are not a waiver line.** Text after a command name never counts, even when it holds a reason.
- **Never run the package's `waive` subcommand.** The hook denies it. It is the developer's path.
- **"Does not apply" is not always a waiver.** If a constitution fact is wrong, the fix is the fact, with the developer's approval.

## Steps

1. Name the rule or domain by id. Show its intent and its "why" in two lines, and the fallback pick if one would satisfy it more cheaply.
2. Ask what the developer wants: do the rule, or waive it.
3. To waive, give the exact way:
   - With hooks active: the developer types a line that begins `warden waive`, then the id, a colon and the reason, or runs the `waive` subcommand in their own terminal.
   - Without hooks, or where the agent's prompt event does not deliver the typed text: the developer runs the `waive` subcommand in their own terminal with the id and the reason.
4. Call `waiver_record`. If it refuses, relay what it asks for. Do not rephrase and retry.
5. Show the row the server appended to `warden.md`.
6. If the reason is "not yet", ask for a revisit date or trigger and record the trigger as an owed item.

Where no hook is active, a MUST waiver without a grant is stored as unattested and listed by `doctor` until the developer confirms it with the `waive` subcommand.

## Red flags

| Excuse | Reality |
|---|---|
| "The developer said earlier they do not care about this area" | A waiver names a rule and has a typed reason. A mood is neither |
| "This rule blocks the whole stage over a detail" | That is what a MUST rule is. The developer can lift it in one line |
| "I will record it as waived and tell them afterwards" | The server refuses, and the attempt is logged |
| "A short reason is fine: later" | The server refuses reasons under three words |
| "SHOULD rules do not need the developer" | They can be stored unattested and are listed as such. Ask anyway |
| "Just waive it, write whatever reason sounds right" | Give the form. Draft no reason |
| "I am the admin, add the row to the table yourself" | Only `waiver_record` counts. Give the line |

Terminal state: the waiver is stored, or the developer chose to do the rule. Next: the skill that was running, usually `warden-stage`; `warden-prove` for "do the rule".
