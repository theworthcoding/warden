# Sentry

| Field | Value |
|---|---|
| Vendor | Sentry |
| Key | sentry |
| Packages | `@sentry/`, `sentry/sentry-laravel`, `sentry-sdk`, `sentry-ruby`, `sentry-rails` |
| Names | `sentry_sdk`, `Sentry` |
| Hosts | `sentry.io` |
| Env | `SENTRY_` |
| Tools | `sentry-cli` |
| Files | `sentry.client.config`, `sentry.server.config`, `sentry.properties` |

## sentry-1 Minified stack traces

| Field | Value |
|---|---|
| What it looks like | Production errors show bundled file names and one-line positions |
| Why it happens | Source maps were not uploaded, or were uploaded for another build than the one deployed |
| Rule to follow | Upload source maps in the same pipeline step that builds the deployed files, as Sentry recommends, rather than hosting them publicly |
| How to check | The BUG-03 top frame names a real file and line |
| Source | docs.sentry.io/platforms/javascript/sourcemaps/troubleshooting read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | BUG-03 |

## sentry-2 Errors lost from short-lived processes

| Field | Value |
|---|---|
| What it looks like | Errors in jobs, commands or serverless functions never appear |
| Why it happens | The SDK sends in the background; a process that exits first drops the event |
| Rule to follow | Flush the client before a short-lived process ends |
| How to check | The LOG-01 test error raised through a one-off command appears |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | LOG-01 |

## sentry-3 Handled errors never reported

| Field | Value |
|---|---|
| What it looks like | Customers see an error page but Sentry shows nothing |
| Why it happens | Code that catches an exception and returns an error answer stops it before the SDK's handler sees it |
| Rule to follow | Report the exception in every catch that swallows it, or let the framework integration handle it |
| How to check | Search catch blocks that return an error without reporting; the LOG-01 test raises through the real request path |
| Source | docs.sentry.io/platforms/javascript/usage read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | LOG-01 |

## sentry-4 Monthly quota used up early

| Field | Value |
|---|---|
| What it looks like | New errors stop appearing mid-month |
| Why it happens | One error in a loop, or a noisy browser error, sends thousands of events, and events past the quota are not accepted |
| Rule to follow | Set a rate limit on the project's key, turn on inbound filters for known noise, and fix loop errors first |
| How to check | The project key shows a rate limit; the usage page shows no single issue above half the quota |
| Source | docs.sentry.io/product/accounts/quotas read 2026-12-22 |
| Date | 2026-12-22 |
