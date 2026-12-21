# Chargebee

| Field | Value |
|---|---|
| Vendor | Chargebee |
| Key | chargebee |
| Packages | `chargebee`, `chargebee/chargebee-php` |
| Hosts | `chargebee.com` |
| Env | `CHARGEBEE_` |

## chargebee-1 Webhook endpoint accepts anyone

| Field | Value |
|---|---|
| What it looks like | Forged events change subscription state |
| Why it happens | Chargebee does not sign webhooks; its documentation recommends protecting the endpoint with basic authentication and HTTPS |
| Rule to follow | Turn on basic authentication for the webhook and fetch the event or its resource from the API before acting |
| How to check | A test posting without credentials gets a 4xx (INT-01) |
| Source | chargebee.com/docs/billing/2.0/site-configuration/webhook_settings read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | INT-01 |

## chargebee-2 Test site and live site mixed

| Field | Value |
|---|---|
| What it looks like | Plans or customers not found after launch |
| Why it happens | The test site and the live site are separate sites with their own keys and catalog ids |
| Rule to follow | Configure the site name, key and plan ids per environment |
| How to check | The example env file names each value |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## chargebee-3 Code for the other catalog model

| Field | Value |
|---|---|
| What it looks like | Code from a guide uses plans and add-ons on a site built on items, or the reverse |
| Why it happens | Chargebee has two product catalog versions: the plans and add-ons of version 1.0 map to items in version 2.0, and each guide is written for one of them |
| Rule to follow | Check which catalog version the site uses before following a guide, and use that version's objects |
| How to check | The code uses one catalog version's objects throughout |
| Source | apidocs.chargebee.com/docs/api/upgrade read 2026-12-22 |
| Date | 2026-12-22 |
