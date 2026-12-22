# Step 6 of 12: laying the foundations

I’ll set up basic protections and a way to spot problems before anyone uses your app.

**Read:** `warden.md`; the `scaffold` checkpoint.

**Do:** the security baseline, structured logs, scrubbing, request ids and the health endpoint. Fetch the procedures `security`, `logging`, `bugs` and `ops` with `procedure_get` when the work reaches them.

**Ask:** nothing by default.

**Prove:** rules LOG-02, LOG-03, SEC-04, SEC-05, OPS-01 and BUG-02, against the local address. Run probe rules with `probe_run`.

**Hand on:** an app that is safe to put on the internet. Production deploys stay denied until the tier reaches `deploy`.
