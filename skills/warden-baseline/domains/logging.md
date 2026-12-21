# Domain: logging

## Pick
Pick: Sentry, project in the constitution's data region. Reason: its free plan also holds an uptime and a cron monitor. Fallback: PostHog error tracking when the developer refuses another account. Exit: the SDK also reports to Bugsink and GlitchTip, which can be self-hosted.

## Order of work
JSON logs with a request id (LOG-02), scrubbing (LOG-03), then the production test error (LOG-01) once the host exists. Then searchable retention and the user id.

## Rules
- LOG-01: a test error raised in production reaches the tracker within five minutes with the production environment. Mistake: raising it locally.
- LOG-02: one local request writes a JSON line with time, level, message and request id. Mistake: JSON in production only.
- LOG-03: sample passwords, tokens, keys and card numbers are masked in the logger and the reporter. Mistake: scrubbing logs but not error reports.
- LOG-04: a host log query returns a line from the day before. Mistake: assuming retention.
- LOG-05: an error raised while signed in shows the internal user id. Mistake: attaching the email.
- LOG-06: a production trace is visible. Mistake: tracing every request at full rate.

## Ask the developer
- Which region should the error tracker store data in?
- Who gets error alerts, and on which channel?

## Red flags
| Thought | Reality |
|---|---|
| "The SDK is installed, so it works" | LOG-01 needs an error seen in the tracker from production |
| "Log the whole request for debugging" | LOG-03: secrets must never reach logs |
| "Text logs are fine for now" | LOG-02 needs JSON with a request id |
