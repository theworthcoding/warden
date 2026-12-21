# Upstash QStash

| Field | Value |
|---|---|
| Vendor | Upstash QStash |
| Key | upstash-qstash |
| Packages | `@upstash/qstash`, `qstash` |
| Hosts | `qstash.upstash.io` |
| Env | `QSTASH_` |

## upstash-qstash-1 Endpoint accepts anyone, or rejects QStash after a while

| Field | Value |
|---|---|
| What it looks like | Unsigned calls are processed, or valid calls fail after a key rotation |
| Why it happens | The endpoint is public; QStash signs the raw body, and keys rotate, so verification needs both the current and the next signing key |
| Rule to follow | Verify every request with the SDK's receiver, the raw body and both keys, before parsing |
| How to check | A test posts an unsigned request and gets a 4xx; config names both key variables |
| Source | upstash.com/docs/qstash/howto/signature read 2026-12-22 |
| Not confirmed | that keys rotate and that verifying with the current key alone fails after a rotation |
| Date | 2026-12-22 |

## upstash-qstash-2 Job runs twice

| Field | Value |
|---|---|
| What it looks like | Duplicate emails or double credit |
| Why it happens | QStash retries any delivery that gets a non-2xx answer or runs past the plan's response time limit |
| Rule to follow | Make the handler idempotent by message id and answer 2xx only after the work is committed |
| How to check | A test delivers one message twice and sees one state change (the INT-02 pattern) |
| Source | upstash.com/docs/qstash/features/retry read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-02 |

## upstash-qstash-3 Nothing arrives in development

| Field | Value |
|---|---|
| What it looks like | Messages are accepted but the handler never runs locally |
| Why it happens | QStash calls a public address and cannot reach localhost |
| Rule to follow | Use the local QStash development server, which keeps messages in memory and loses them on restart, or a public tunnel in development |
| How to check | The local run log shows the handler receiving a message |
| Source | upstash.com/docs/qstash/howto/local-development read 2026-12-22 |
| Date | 2026-12-22 |
