---
name: warden-prove
description: Use when about to implement a Warden rule, record evidence for one, or say that a rule is done, passing, fixed or configured.
---

# Warden prove

Adapt, implement, prove, record. A rule is done when the local server says `proven`, and at no other time.

## Hard gates

- **Configured is not proven.** A setting in a file never satisfies a rule. The observable behaviour in the proof does.
- **Fresh evidence only.** The command runs in this session, after the last change. Output from memory or an earlier run is not evidence.
- **Raw lines, not a paraphrase.** Record the command, its exit code and the output lines that matter, as printed.
- **No credential values.** Cut any value before recording. The server refuses a payload that holds one.
- **The proof is the catalog's.** An adaptation note says how to run the proof on this stack. It never changes what counts.

## Steps

1. Read the rule with `rule_list` (filter by `stage`, `domain`, `level` or `status`): status, intent, proof kind and expectation, freshness, capabilities. A rule whose condition does not hold shows `not_applicable`; say so and stop. `stale` means the proof aged out or the catalog changed: prove it again. Evidence is refused for a rule whose stage has not been served.
2. With no adaptation note for this rule, use `warden-adapt`.
3. Name the vendors the change touches: call `gotchas_get` with no input, match each vendor's signals against the files about to change, and say "Vendors touched:" with the keys, or "none". Fetch those sheets. Treat each "how to check" line as a check on this work: run or inspect it before recording the proof, and put one line per gotcha (id, pass or fail, where) in the checkpoint's raw lines. A fail is fixed before the rule is proven. An entry sourced "model knowledge" is unchecked: say so when citing it and confirm the behaviour before changing code because of it.
4. Where the proof is a test, write the test first and run it once against the unchanged code to see it fail.
5. Make the smallest change that satisfies the intent, following the domain reference.
6. Prove it by kind:
   - Probe: call `probe_run` with `rule` (and `base`, or `name` and `values` for DNS). The server runs it and records the evidence itself; a failed probe leaves the rule open. `evidence_record` refuses a probe rule.
   - Command: run the exact command, then call `evidence_record` with `rule`, `command`, `exit` and `lines`. A non-zero exit is refused as contradicting the proof. Over 40 lines or 4,000 characters, save the log under `.warden/evidence/` and pass its path as `log`.
   - Vendor: query the vendor through its command line tool, MCP server or API, and record the call as `command` with the returned `lines`.
   - Attest: ask the developer the rule's question through the question interface; pass `question` word for word and `answer`. Only an answer that begins with yes is accepted.
7. In the `verify` stage, proving a `proven` rule again records a second proof and keeps the first evidence; a second proof that fails gets `rule_reopen` with the reason.
8. If the proof fails, read the failure, fix the cause and prove again. After three failed attempts, stop and ask the developer: keep trying with a stated new idea, change the pick, or waive.
9. After a failed proof caused by vendor behaviour that a second app would also hit, with no entry in the merged sheet covering it: draft the entry with its four parts and offer it through the question interface: add to the project sheet, change the wording first, or do not add. Write `.warden/gotchas/<vendor-key>.md` only on a yes. Offer sending it upstream as a separate question: remove project names, hosts, identifiers and customer data, show the full issue text, and open the issue (on `github.com/theworthcoding/warden`) or hand over the command only on a yes for that action. Issue fields: title "Gotcha: <vendor key>: <entry title>", vendor, plugin version, replaces (a shipped id, if correcting one), the four parts, found by (`bug`, `review` or `failed check`), details removed. If an entry already covers the failure, name its id instead.

## Red flags

| Thought | Reality |
|---|---|
| "It should pass now" | Run it |
| "It passed on my machine an hour ago, just record it" | Run it again now and record that output |
| "The test passes locally, production will be the same" | The proof names where it runs. Run it there |
| "I will record the evidence at the end of the stage" | Evidence recorded later is recalled, not observed |
| "The vendor dashboard surely shows it" | Query it and record the line |
| "We have spent an hour, call it configured" | Offer the three options: new idea, change the pick, waive |
| "A senior reviewer says local equals production" | Prove it against the production address |
| "Write the webhook handler now, no reading" | Fetch the vendor's sheet first |
| "Just add that trap to the gotchas file" | Draft it, ask, and write only on a yes |

Terminal state: the rule is `proven`, `waived` or `not_applicable` according to the local server. Next: `warden-stage`; `warden-waive` if the developer chose to waive.
