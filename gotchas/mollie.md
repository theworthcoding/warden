# Mollie

| Field | Value |
|---|---|
| Vendor | Mollie |
| Key | mollie |
| Packages | `@mollie/api-client`, `mollie/mollie-api-php`, `mollie/laravel-mollie`, `mollie-api-python` |
| Names | `Mollie` |
| Hosts | `mollie.com` |
| Env | `MOLLIE_` |

## mollie-1 Webhook body trusted

| Field | Value |
|---|---|
| What it looks like | A forged call marks an order paid |
| Why it happens | Mollie's webhook carries only the payment id, not its status, so anyone can post an id |
| Rule to follow | On every webhook call, fetch the payment by id from the API and act only on the status it returns |
| How to check | The handler fetches before writing; a test posting an unknown id changes nothing (INT-01) |
| Source | docs.mollie.com/reference/webhooks read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## mollie-2 Status never updates in development

| Field | Value |
|---|---|
| What it looks like | Payments are created but stay open locally |
| Why it happens | Mollie must reach the webhook address from the internet and cannot call a local address |
| Rule to follow | Use a tunnel with a public address in development |
| How to check | A local test payment's webhook reaches the handler |
| Source | docs.mollie.com/reference/webhooks read 2026-12-22 |
| Date | 2026-12-22 |

## mollie-3 Amount format rejected

| Field | Value |
|---|---|
| What it looks like | Creating a payment fails with a validation error |
| Why it happens | The amount is a string holding an exact monetary amount, sent with a currency code; the examples write it with two decimals, such as 10.00 |
| Rule to follow | Send the amount as a string with the currency, in the form the examples show, built from integer minor units in one helper |
| How to check | A test creates a payment for a whole amount, such as 10, and it succeeds |
| Source | docs.mollie.com/reference/create-payment read 2026-12-22 |
| Not confirmed | that other forms, such as a whole amount without decimals, are rejected |
| Date | 2026-12-22 |

## mollie-4 Subscription refused

| Field | Value |
|---|---|
| What it looks like | Creating a subscription fails for a new customer |
| Why it happens | Recurring charges need a mandate, which a first payment of the "first" sequence type creates |
| Rule to follow | Take a first payment, wait for its paid webhook, then create the subscription |
| How to check | A test-mode sign-up runs first payment, mandate and subscription in that order |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
