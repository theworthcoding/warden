# Stripe

| Field | Value |
|---|---|
| Vendor | Stripe |
| Key | stripe |
| Packages | `stripe`, `@stripe/`, `stripe/stripe-php`, `laravel/cashier` |
| Names | `Stripe` |
| Hosts | `stripe.com` |
| Env | `STRIPE_` |
| Tools | `stripe` |

## stripe-1 Webhook signature never verifies

| Field | Value |
|---|---|
| What it looks like | Every webhook fails its signature check, or someone turns verification off to make it work |
| Why it happens | Stripe signs the exact bytes it sent; frameworks parse JSON first, and re-encoded JSON never matches |
| Rule to follow | Verify against the raw request body, before any parsing, with the library's verify function |
| How to check | The webhook route reads the raw body and passes it to the verify call; the INT-01 test sends a wrongly signed payload and gets a 4xx |
| Source | docs.stripe.com/webhooks read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## stripe-2 A secret or id from the wrong mode

| Field | Value |
|---|---|
| What it looks like | Signatures fail only in production, or checkout says a price does not exist |
| Why it happens | Test and live mode have separate keys, prices, products and customers; each webhook endpoint, and each local listen session, has its own signing secret |
| Rule to follow | Keep keys, price ids and the webhook secret per environment in configuration; create live prices and copy the live endpoint's secret before launch |
| How to check | The example env file names each value; prices are read by id from configuration (PAY-06); a live endpoint test delivery succeeds |
| Source | docs.stripe.com/webhooks and docs.stripe.com/keys read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | PAY-06 |

## stripe-3 Success page treated as payment

| Field | Value |
|---|---|
| What it looks like | Users get access without paying, or paying users wait for nothing |
| Why it happens | Customers are not guaranteed to reach the success page, and some payment methods settle later, so Stripe requires webhooks for fulfilment |
| Rule to follow | Grant access from verified webhook events, including the delayed-payment success event. Stripe also lets the success page run the same idempotent fulfilment after checking the session's payment status, but PAY-02 keeps state changes in the webhook handler |
| How to check | The success route changes no order or subscription state (PAY-02) |
| Source | docs.stripe.com/checkout/fulfillment read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | PAY-02 |

## stripe-4 Events twice or out of order

| Field | Value |
|---|---|
| What it looks like | A cancelled subscription shows active, or a credit is granted twice |
| Why it happens | Stripe can deliver an event more than once and does not guarantee order |
| Rule to follow | Store handled event ids and skip repeats; before writing, fetch the current object from the API, and never order events by their created time |
| How to check | The INT-02 test delivers one event twice; a test delivers an update before the create and the final state is right |
| Source | docs.stripe.com/webhooks read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-02 |

## stripe-5 Amounts off by a factor of 100

| Field | Value |
|---|---|
| What it looks like | A 10.00 price charges 1,000.00 or 0.10 |
| Why it happens | Amounts are whole numbers in the currency's minor unit. Zero-decimal currencies such as the Japanese yen take the whole amount, and a few, such as the Icelandic krona (ISK), are zero-decimal yet still sent with two decimals that are always 00 |
| Rule to follow | Keep money as integers in minor units and convert through one helper that knows each currency's decimals and the special cases Stripe's currencies page lists |
| How to check | Search for amounts multiplied or divided by 100 outside the helper; a test formats a yen and a dollar amount |
| Source | docs.stripe.com/currencies read 2026-12-22 |
| Date | 2026-12-22 |
