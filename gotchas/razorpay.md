# Razorpay

| Field | Value |
|---|---|
| Vendor | Razorpay |
| Key | razorpay |
| Packages | `razorpay`, `razorpay/razorpay` |
| Names | `Razorpay` |
| Hosts | `razorpay.com` |
| Env | `RAZORPAY_` |

## razorpay-1 Browser success trusted

| Field | Value |
|---|---|
| What it looks like | An order is marked paid from the checkout's success callback alone |
| Why it happens | The callback runs in the browser and can be faked |
| Rule to follow | Verify the returned payment signature on the server with the key secret (over the order and payment ids, or for subscriptions the payment and subscription ids), and let webhooks drive state |
| How to check | The handler verifies before any state change; a test with a forged signature changes nothing |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## razorpay-2 Payments refund themselves

| Field | Value |
|---|---|
| What it looks like | Customers paid, and days later the money went back |
| Why it happens | A payment is first authorized; one not captured within the configured capture timeout is refunded automatically |
| Rule to follow | Check the capture setting and set it explicitly, or capture in the authorized-payment handler |
| How to check | A test-mode payment ends in the captured state |
| Source | razorpay.com/docs/us/payments/refunds/auto-refunds read 2026-12-22 |
| Date | 2026-12-22 |

## razorpay-3 Webhook secret is not the API secret

| Field | Value |
|---|---|
| What it looks like | Every webhook signature fails |
| Why it happens | Webhooks are signed with the secret set on the webhook, not the API key secret, over the raw body |
| Rule to follow | Store the webhook secret separately and verify the raw body with it |
| How to check | The example env file names both secrets; the INT-01 test passes |
| Source | razorpay.com/docs/us/webhooks/validate-test read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## razorpay-4 Amount off by a factor of 100

| Field | Value |
|---|---|
| What it looks like | A 499 rupee plan charges 4.99 |
| Why it happens | Amounts are integers in paise, the smallest unit |
| Rule to follow | Keep amounts as integers in paise and convert in one helper |
| How to check | Search for amounts converted outside the helper |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
