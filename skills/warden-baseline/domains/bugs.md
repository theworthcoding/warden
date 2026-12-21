# Domain: bugs

## Pick
Pick: Sentry releases and source maps, a request id on every response, log line and error, and the debug drill. Reason: a later debugging session is fast only if release, request and user can be joined, and errors already past cannot be joined afterwards. Fallback: OpenTelemetry trace ids as the request id when the app already traces. Exit: the request id is the app's own.

## Order of work
Request id at foundation (BUG-02), release and source maps at deploy (BUG-01, BUG-03), the drill at operate (BUG-04). Local start command, agent rule and templates at scaffold.

## Rules
- BUG-01: a test error's release equals the commit the host reports. Mistake: a release named "latest".
- BUG-02: each response carries a request id header, and the same id is in that request's log lines and error reports. Mistake: a new id per log line.
- BUG-03: a production trace names original files and lines that exist. Mistake: uploading source maps after the deploy.
- BUG-04: starting from a request id alone, log lines, error and user are found. Mistake: describing the drill instead of running it.
- BUG-05: the runbook holds a first-response list. Mistake: a long essay.
- BUG-06: the production 404 page shows the request id and a support contact. Mistake: the id only in headers.
- BUG-07: one command starts app, database and worker with seed data. Mistake: a README of ten steps.
- BUG-08: the agent instruction file says a bug fix starts with a failing test. Mistake: writing it in chat only.
- BUG-09: one trace id follows a request into the worker. Mistake: losing it at the queue.
- BUG-10: a bug report template asks for the request id. Mistake: none.

## Ask the developer
- Who answers a customer who writes "it is broken"?
- Which address is the support contact?

## Red flags
| Thought | Reality |
|---|---|
| "I will guess the cause and patch it" | Pin it with a failing test first |
| "Source maps can wait" | BUG-03 is a MUST rule |
| "The drill is obvious" | Run it once on production |
