# OpenTelemetry

| Field | Value |
|---|---|
| Vendor | OpenTelemetry |
| Key | opentelemetry |
| Packages | `@opentelemetry/`, `opentelemetry-api`, `opentelemetry-sdk`, `open-telemetry/` |
| Names | `opentelemetry` |
| Env | `OTEL_` |

## opentelemetry-1 Trace stops at the queue

| Field | Value |
|---|---|
| What it looks like | A request's trace ends when it enqueues a job; the worker starts a new trace |
| Why it happens | Trace context is usually carried by instrumentation libraries, and otherwise must be passed by hand through the propagation interface |
| Rule to follow | Put the trace context in the job payload when enqueuing and restore it in the worker |
| How to check | One trace shows both the request and the job (BUG-09) |
| Source | opentelemetry.io/docs/concepts/context-propagation read 2026-12-22 |
| Not confirmed | that queue libraries often do not carry the context into jobs on their own |
| Date | 2026-12-22 |
| Rules | BUG-09 |

## opentelemetry-2 Instrumentation misses libraries

| Field | Value |
|---|---|
| What it looks like | Traces show the request but no database or HTTP spans |
| Why it happens | On Node, automatic instrumentation must load before the libraries it patches are imported |
| Rule to follow | Load the SDK first, before any other import, for example through the runtime's preload option |
| How to check | A trace from one request shows a database span |
| Source | opentelemetry.io/docs/languages/js/getting-started/nodejs read 2026-12-22 |
| Date | 2026-12-22 |

## opentelemetry-3 Spans lost on exit

| Field | Value |
|---|---|
| What it looks like | Commands, jobs and serverless functions show no traces |
| Why it happens | The batch processor exports on a timer; a process that exits first drops its spans |
| Rule to follow | Shut down or flush the SDK before a short-lived process ends |
| How to check | A one-off command's span appears in the trace store |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
