# Lago

| Field | Value |
|---|---|
| Vendor | Lago |
| Key | lago |
| Packages | `lago-javascript-client`, `getlago/lago-php-client`, `lago-python-client` |
| Hosts | `getlago.com` |
| Env | `LAGO_` |

## lago-1 Usage counted twice or lost

| Field | Value |
|---|---|
| What it looks like | Bills show double usage after retries, or a real event is refused |
| Why it happens | Lago deduplicates by transaction id, so a retry with a new id is billed twice. A reused id with a different timestamp is billed again, and with the same timestamp it is refused or overwrites the first, depending on the storage |
| Rule to follow | Derive the transaction id from the business event; a retry resends the same id, timestamp and payload, and a new event gets a new id; always send the timestamp |
| How to check | A test sends one event twice and the meter counts it once |
| Source | getlago.com/docs/guide/events/ingesting-usage read 2026-12-22 |
| Date | 2026-12-22 |
