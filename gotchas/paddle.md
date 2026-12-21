# Paddle

| Field | Value |
|---|---|
| Vendor | Paddle |
| Key | paddle |
| Packages | `@paddle/`, `laravel/cashier-paddle`, `paddle-python-sdk` |
| Names | `Paddle` |
| Hosts | `paddle.com` |
| Env | `PADDLE_` |

## paddle-1 Webhook signature mismatch

| Field | Value |
|---|---|
| What it looks like | Every webhook fails verification |
| Why it happens | The signature header holds a timestamp and a hash over the timestamp and the raw body; parsed JSON breaks it |
| Rule to follow | Verify the unchanged raw body with the notification destination's secret, through the SDK's helper where there is one |
| How to check | The INT-01 test with a wrongly signed payload gets a 4xx |
| Source | developer.paddle.com/webhooks/about/signature-verification read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## paddle-2 Sandbox and live mixed

| Field | Value |
|---|---|
| What it looks like | Checkout opens but fails, or API calls return not found |
| Why it happens | The sandbox is a separate account with its own API key, client-side token, price ids and API host, and the browser library must be told which environment it runs in |
| Rule to follow | Configure all four per environment and set the browser library's environment explicitly |
| How to check | The example env file names each value; a sandbox purchase succeeds and the live checkout opens before launch |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## paddle-3 Code written for Paddle Classic

| Field | Value |
|---|---|
| What it looks like | Fields such as vendor id, vendor auth code or passthrough do not exist |
| Why it happens | Paddle Billing replaced Paddle Classic with a different API; many tutorials still describe Classic |
| Rule to follow | Use only the Paddle Billing API and SDKs |
| How to check | Search the code for vendor id, vendor auth code and passthrough |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## paddle-4 Payment not tied to a user

| Field | Value |
|---|---|
| What it looks like | A webhook arrives, but the app cannot tell who paid |
| Why it happens | The app's user id reaches Paddle's events only if checkout passed it as custom data |
| Rule to follow | Pass the internal user id in the checkout's custom data and read it from transaction events; a subscription created by that transaction gets a copy of the custom data |
| How to check | A test purchase's webhook carries the user id, and the handler looks the user up by it, not by email |
| Source | developer.paddle.com/build/transactions/custom-data read 2026-12-22 |
| Date | 2026-12-22 |
