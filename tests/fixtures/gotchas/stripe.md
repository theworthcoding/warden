# Stripe

| Field | Value |
|---|---|
| Vendor | Stripe |
| Key | stripe |
| Packages | `stripe`, `@stripe/stripe-js` |
| Names | StripeClient |
| Hosts | api.stripe.com |
| Env | STRIPE_ |

## stripe-1 Webhook body parsed before verification

| Field | Value |
|---|---|
| What it looks like | Signature checks fail on every webhook. |
| Why it happens | The framework parsed the body, so the raw bytes are gone. |
| Rule to follow | Verify the signature against the raw request body. |
| How to check | Search the webhook handler for the raw body read. |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## stripe-2 Test keys in production

| Field | Value |
|---|---|
| What it looks like | Payments succeed but no money arrives. |
| Why it happens | The test-mode key was deployed. |
| Rule to follow | Check the key mode at start-up. |
| How to check | Read the start-up check. |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## stripe-3 Idempotency keys reused

| Field | Value |
|---|---|
| What it looks like | A second charge returns the first result. |
| Why it happens | The key was reused across different requests. |
| Rule to follow | Derive the key from the operation. |
| How to check | Search for the idempotency key source. |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
