# Domain: ops

## Pick
Pick: Sentry's uptime and cron monitors, and RUNBOOK.md in the repository. Reason: monitor and error live in one account. Fallback: UptimeRobot when Sentry is not the tracker, or the free monitor checks less often than every five minutes. Exit: monitors are settings.

## Order of work
Health endpoint at foundation (OPS-01), monitor and alerts at operate (OPS-02, OPS-03), then the runbook (OPS-04), then heartbeat, status page, rotation drill and spend limit.

## Rules
- OPS-01: the health path answers 200 only when the database is reachable. Mistake: a static "ok".
- OPS-02: an outside monitor checks production health every five minutes or faster and the last check passed. Mistake: pointing at the home page.
- OPS-03: a test alert reached the developer's channel, and the developer confirms. Mistake: calling the rule done when it exists.
- OPS-04: RUNBOOK.md has six headings: deploy, roll back, restore, rotate a secret, read logs, vendor contacts. Mistake: headings with no commands.
- OPS-05: the backup and each scheduled job check in to a heartbeat monitor. Mistake: monitoring the web only.
- OPS-06: a status address answers. Mistake: a page nobody can reach during an outage.
- OPS-07: one secret was rotated by following the runbook. Mistake: rotating from memory.
- OPS-08: host spending has a limit or an alert at the budget. Mistake: no alert.
- OPS-09, OPS-10: escalation and a weekly note. Mistake: building them early.

## Ask the developer
- Where should alerts go: phone, inbox or both?
- What is the monthly budget for hosting?

## Red flags
| Thought | Reality |
|---|---|
| "The alert rule exists, so it works" | OPS-03 needs a real alert that arrived |
| "The runbook can say TODO for restore" | The restore command is why it exists |
| "Health can return 200 without the database" | That hides the failure it should show |
