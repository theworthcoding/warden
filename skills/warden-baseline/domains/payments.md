# Domain: payments

## Pick
The pick depends on seller country, what is sold and to whom. The server applies the first eligible row. If no row fits a digital product and Stripe serves the seller, use Stripe Checkout with Stripe Billing for subscriptions. Confirm uncertain eligibility before recommending a provider. Use the gateway's own subscription product with a local table kept in step by webhooks. Add Chargebee or self-hosted Lago only for two gateways sharing a plan catalog, metered pricing or quotes. Never build a billing engine. PayPal is the second method (PAY-09). Live mode needs its own yes. Rules apply only when something is sold. PAY-03 and PAY-04 apply only to subscriptions.

| # | Seller | Sold | To | Pick |
|---|---|---|---|---|
| 1 | Any | Nothing yet | n/a | None; "choose payments" goes on the owed list |
| 2 | Managed Payments country | Subscription or digital | Many countries | Stripe Checkout, Managed Payments, Billing, portal |
| 3 | Stripe country, no Managed Payments | Subscription or digital | Many countries | Paddle |
| 4 | India | Subscription or digital | Outside India | Dodo Payments |
| 5 | India | Anything | India | Razorpay, with Subscriptions |
| 6 | India | Subscription or digital | Both | Dodo (abroad) and Razorpay (India) |
| 7 | None of Stripe, Paddle, Razorpay | Subscription or digital | Any | Dodo Payments |
| 8 | Stripe country | Services or invoices | Businesses | Stripe Invoicing, payment links |
| 9 | India | Services or invoices | Businesses | Razorpay links and invoices |
| 10 | Stripe country | Physical goods | Any | Stripe Checkout |
| 11 | EEA, Switzerland, UK | Anything | Mostly home market | Mollie instead of 2 or 3, if asked |

## Order of work
Hosted checkout (PAY-01), webhook-driven state (PAY-02), tax (PAY-05), portal and failed renewals (PAY-03, PAY-04). Read INT-01 and INT-02 first: they govern the webhooks.

## Rules
- PAY-01: card data never touches the app. Mistake: a custom card form.
- PAY-02: only verified webhooks change paid state. Mistake: trusting the success page.
- PAY-03: a test customer cancels without the developer. Mistake: a cancel link by email.
- PAY-04: a failed renewal gives past due, a notice and kept access. Mistake: cutting access at once.
- PAY-05: tax is handled by a merchant of record or the gateway tax product. Mistake: ignoring it.
- PAY-06: prices live in the gateway and are read by id. Mistake: a hard-coded amount.
- PAY-07: one real low-value purchase and refund in live mode. Mistake: testing only in test mode.
- PAY-08: receipts reach customers. Mistake: customer emails off.
- PAY-09: a second method appears at checkout. Mistake: none.
- PAY-10, PAY-11: annual plans, a layer across gateways. Mistake: early.

## Ask the developer
- What exactly is sold, to whom, from which country?
- If the budget is zero or the founder is wary of payments, first offer a free first version and choosing payments later.
- Ask about a new fee only after verifying the price for the seller's country. Show the page and date. Keep any acceptance already recorded for the same fee.

## Red flags
| Thought | Reality |
|---|---|
| "The success page grants access" | Only the webhook does |
| "Use live keys to test faster" | Test mode until its own yes |
| "Build our own billing" | Never in v1 |
