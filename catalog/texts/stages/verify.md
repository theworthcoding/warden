# Step 11 of 12: checking everything

I’ll run the important checks again so you know what’s ready to launch.

**Read:** this stage receives no checkpoint from any earlier stage.

**Do:** dispatch the `warden-verifier` subagent with its brief from `procedure_get`. Give it only the rule ids, intents and proofs; the constitution's commands and addresses; the capability table; and the gotchas sheets for its rules' vendors. Never give it checkpoints, earlier evidence or adaptation notes. It proves again every MUST rule whose evidence came from the agent, without seeing how it was done the first time. Re-run every probe rule with `probe_run`.

**Ask:** nothing.

**Prove:** each MUST rule has a second proof newer than this stage's serve. A failed second proof is reported with `rule_reopen`; the tier stays in this stage until the rule is fixed or waived.

**Hand on:** the verified rule table.
