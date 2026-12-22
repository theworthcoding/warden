# Step 7 of 12: putting it online

I’ll put your app online so it can open at a web address.

**Read:** `warden.md`; the `foundation` checkpoint; the confirmed domain in `product.md`.

**Do:** create the production project on the picked host with the app, its worker and its database. Store secrets in the host's secret store. Point the domain. Wire the pipeline, the migration step, the release tag and the nightly backup job.

**Ask:** one yes for the first production deploy, one yes per paid step, and have the developer perform the DNS change or approve it.

**Prove:** rules LOG-01, SEC-06, SEC-08, PERF-03, SHIP-03, SHIP-04, SHIP-05, BUG-01 and BUG-03, against production.

**Hand on:** the production address; write it to the Production URL row of `warden.md`. From here the pre-tool hook allows deploys.

This stage ends at a developer stop.
