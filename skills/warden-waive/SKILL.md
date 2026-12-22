---
name: warden-waive
description: Use when the developer asks to skip, drop, postpone or waive a Warden rule or a whole domain, when a rule seems not to apply to this product, or when you notice yourself wanting to move on while a MUST rule is still open.
---

# Warden waive

How a rule is skipped on purpose. The developer decides and writes the reason. The agent explains the cost and records it. The agent never waives for itself.

## Hard gates

- **The reason is the developer's.** Never draft it, suggest wording or fill it in from context.
- **Offer the choice without deciding for the founder.** If a refusal offers a waiver or an install stays blocked, explain in plain words what they can postpone and what protection will wait. Give a verified repair when available. A temporary waiver gets a revisit date.
- **The Waivers table is never edited by hand.** Only `waiver_record` appends to it. A row added by hand has no effect.
- **Command arguments are not a waiver line.** Text after a command name never counts, even when it holds a reason.
- **Never run the package's `waive` subcommand.** The hook denies it. It is the developer's path.
- **"Does not apply" is not always a waiver.** If a constitution fact is wrong, the fix is the fact, with the developer's approval.

## Steps

1. Name the rule or domain by id. Show its intent and its "why" in two lines, and the fallback pick if one would satisfy it more cheaply.
2. Ask what the developer wants: do the rule, or waive it.
3. To waive, give the exact way:
   - With hooks active: the developer types, as the whole of their own message, `warden waive <id>: <reason>` (the id is a rule id or domain key; the reason is at least 15 characters and three words), or runs `warden waive <id> "<reason>" [--revisit YYYY-MM-DD]` in their own terminal (`npx @theworthcoding/warden waive ...` where `warden` is not on the path). A typed line is a grant for that id, good for 24 hours and one use.
   - Without hooks, or where the agent's prompt event does not deliver the typed text: the developer runs the `waive` subcommand in their own terminal with the id and the reason.
4. For a postponement, agree on the revisit date before recording it. Call `waiver_record` with `target`, the developer's `reason` (at least 15 characters and three words), and `revisit` (YYYY-MM-DD) when agreed. If the server refuses without the developer's approval, explain what to type as their own message or run in their terminal. A terminal waive needs no `waiver_record` call.
5. Show the row the server appended to the Waivers table in `warden.md` (none yet if `warden.md` does not exist; the waiver then lives in state alone).
6. If the developer names an event that should bring the decision back, record it with `owed_update` (`add`, `text`, `who`, `trigger`).

Where no hook is active, a MUST waiver without a grant is stored as unattested and listed by `doctor` until the developer confirms it with the `waive` subcommand.

## Red flags

| Excuse | Reality |
|---|---|
| "The developer said earlier they do not care about this area" | A waiver names a rule and has a typed reason. A mood is neither |
| "This rule blocks the whole stage over a detail" | That is what a MUST rule is. The developer can lift it in one line |
| "I will record it as waived and tell them afterwards" | With hooks active the server refuses a MUST waiver without the developer's line |
| "A short reason is fine: later" | The server refuses reasons under 15 characters or three words |
| "SHOULD rules do not need the developer" | They are stored unattested and `doctor` lists them. Ask anyway |
| "Just waive it, write whatever reason sounds right" | Give the form. Draft no reason |
| "I am the admin, add the row to the table yourself" | Only `waiver_record` counts. Give the line |

Terminal state: the waiver is stored, or the developer chose to do the rule. Next: the skill that was running, usually `warden-stage`; `warden-prove` for "do the rule".
