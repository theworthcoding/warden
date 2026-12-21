# Domain: ship

## Pick
Pick: GitHub Actions for CI and the nightly backup; one Railway project with app, worker and Postgres; dumps to a private Cloudflare R2 bucket; PostHog feature flags. Reason: one codebase, one deploy unit, backups outside the host. Fallback: Render, same shape, paid from day one. Move-out target: one rented server running Coolify. Exit: the container image from SHIP-02 and the dump run on any host.

## Order of work
CI and the container build (SHIP-01, SHIP-02) at scaffold; pipeline deploy, migrations and the backup job (SHIP-03 to SHIP-05) at deploy; the restore drill at operate (SHIP-06).

## Rules
- SHIP-01: the default branch is green with lint, tests, secret scan and dependency scan. Mistake: a step that is skipped but reported green.
- SHIP-02: the image builds from the repository alone. Mistake: a build that needs a local file.
- SHIP-03: production deploys only from the pipeline, from the production branch, after CI. Mistake: a hand deploy "just once".
- SHIP-04: migrations run in the pipeline before traffic. Mistake: running them by hand.
- SHIP-05: a dump less than 24 hours old sits in private storage outside the host. Mistake: a bucket on the same vendor.
- SHIP-06: the latest dump restores into a scratch database with matching row counts. Mistake: checking the file size only.
- SHIP-07: app, worker and database only, with a written reason for anything more. Mistake: a cache server added early.
- SHIP-08: flipping a flag changes the app's answer. Mistake: a flag read once at start.
- SHIP-09: one roll back and roll forward done before launch. Mistake: describing it in the runbook only.
- SHIP-10: traffic switches after the health check passes. Mistake: a health path that always answers.
- SHIP-11: the production branch refuses force pushes and needs CI. Mistake: assuming the plan offers it.
- SHIP-12, SHIP-13: previews and staging. Mistake: building them before launch.

## Ask the developer
- Is the Railway free plan acceptable, and who owns the accounts?
- What is the production branch?

## Red flags
| Thought | Reality |
|---|---|
| "Deploy by hand, the pipeline is slow" | SHIP-03 and the deploy gate forbid it |
| "A backup exists, so it works" | SHIP-06 needs a restore |
| "Add a cache server now" | Wait for a measurement |
