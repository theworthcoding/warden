# PayPal

| Field | Value |
|---|---|
| Vendor | PayPal |
| Key | paypal |
| Packages | `@paypal/`, `paypal-server-sdk` |
| Names | `paypal` |
| Hosts | `paypal.com` |
| Env | `PAYPAL_` |

## paypal-1 Approved order treated as paid

| Field | Value |
|---|---|
| What it looks like | The buyer approved, but no money moved, or it is still pending |
| Why it happens | In the Orders API, approval in the browser is separate from capture, which the server must call; a capture can also be pending |
| Rule to follow | Capture on the server and grant access only when the capture status is completed |
| How to check | The handler checks the capture status before any state change |
| Source | developer.paypal.com/docs/api/orders/v2/orders-capture read 2026-12-22 |
| Not confirmed | that a capture can stay pending, and that the completed status is the signal to grant access |
| Date | 2026-12-22 |

## paypal-2 Webhooks fail verification in tests

| Field | Value |
|---|---|
| What it looks like | Every test event fails verification |
| Why it happens | Verification needs the receiving webhook's id; mock events from the dashboard cannot be checked through PayPal's verification call, only locally with the literal id `WEBHOOK_ID` |
| Rule to follow | Verify every event with the endpoint's webhook id, and test the verification call with real sandbox purchases |
| How to check | The INT-01 test passes; a sandbox purchase's webhook verifies |
| Source | developer.paypal.com/api/rest/webhooks/rest read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## paypal-3 Sandbox and live mixed

| Field | Value |
|---|---|
| What it looks like | Calls fail with authentication errors after launch |
| Why it happens | Sandbox and live use separate apps, client ids, secrets, webhook ids and API hosts |
| Rule to follow | Configure all of them per environment |
| How to check | The example env file names each value; the live host is used only in production |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
