# Domain: integrations

## Pick
Pick: verify, queue and retry on the stack's own database-backed queue. Reason: no new service or account. Fallback: Upstash QStash when the deploy has no worker process. Exit: it is the app's own code; QStash delivers plain HTTP calls any queue can replace.

## Order of work
Webhook signatures first (INT-01), then idempotency (INT-02), then outbound timeouts and retry bounds (INT-03). Then the queue-based SHOULD rules.

## Rules
- INT-01: unsigned and wrongly signed payloads get a 4xx, signed ones a 2xx. Mistake: verifying a re-encoded body and not the raw one.
- INT-02: one event delivered twice changes state once. Mistake: checking idempotency only by timestamp.
- INT-03: every outbound call has a timeout and a bounded retry with growing delay. Mistake: a library default of no timeout.
- INT-04: the route enqueues and answers 2xx at once. Mistake: doing the work in the request.
- INT-05: each vendor client is built from one configuration place. Mistake: an inline key in a helper.
- INT-06: a job that fails past its last retry is stored and reported. Mistake: the failure is only logged.
- INT-07: the suite passes with outbound network denied. Mistake: tests that call the real vendor.
- INT-08: repeated failures stop calls for a cool-off. Mistake: retrying forever.
- INT-09: raw webhook events are kept 30 days. Mistake: no purge, so the table grows without bound.

## Ask the developer
- Does the deploy run a worker process, or only the web process?
- Which third parties will call the app or be called by it?

## Red flags
| Thought | Reality |
|---|---|
| "The vendor's IP is trusted, skip the signature" | Anyone can post to a public route. Verify |
| "Retries are the vendor's problem" | Every vendor redelivers. Handle it twice |
| "Do the work first, answer after" | Answer at once and queue the work |
