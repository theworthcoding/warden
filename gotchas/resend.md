# Resend

| Field | Value |
|---|---|
| Vendor | Resend |
| Key | resend |
| Packages | `resend`, `resend/resend-php`, `resend/resend-laravel` |
| Names | `Resend` |
| Hosts | `resend.com` |
| Env | `RESEND_` |

## resend-1 Mail only reaches your own address

| Field | Value |
|---|---|
| What it looks like | Sends to customers fail with a 403 whose message says testing emails go only to your own address |
| Why it happens | Until a domain is verified, Resend lets you send only from its test domain to your own account address |
| Rule to follow | Verify the sending domain (EML-01) before any real send and send from an address on it |
| How to check | The domain list shows the domain verified; EML-02 delivers to a second address |
| Source | resend.com/docs/knowledge-base/403-error-resend-dev-domain read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | EML-02 |

## resend-2 Webhook signature fails

| Field | Value |
|---|---|
| What it looks like | Bounce and complaint events are rejected |
| Why it happens | Webhooks are signed with three headers over the raw body, in the Svix format |
| Rule to follow | Verify the raw body with the webhook's signing secret before parsing |
| How to check | The INT-01 test passes for the email webhook route |
| Source | resend.com/docs/webhooks/verify-webhooks-requests read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## resend-3 Bursts fail with 429

| Field | Value |
|---|---|
| What it looks like | A loop that sends many messages fails part way |
| Why it happens | The API allows 10 requests a second per team by default, per the rate-limit page read 2026-12-22, with daily and monthly quotas as well |
| Rule to follow | Send from the queue with retries on 429, and use the batch endpoint, up to 100 emails a call, for many messages |
| How to check | The EML-05 test passes; no send call sits in a loop outside a job |
| Source | resend.com/docs/api-reference/rate-limit read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | EML-05 |

## resend-4 Bounces tested on made-up addresses

| Field | Value |
|---|---|
| What it looks like | Sender reputation drops during development |
| Why it happens | Sending to invented addresses damages the domain's reputation |
| Rule to follow | Test with Resend's own `resend.dev` test addresses, such as the delivered and bounced ones; test sends still count against the sending quota |
| How to check | The EML-03 test uses those addresses |
| Source | resend.com/docs/dashboard/emails/send-test-emails read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | EML-03 |
