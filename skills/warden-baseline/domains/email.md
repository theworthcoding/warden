# Domain: email

## Pick
Pick: Resend, with the sending domain added at provision. Reason: official SDKs, bounce and complaint webhooks, a readable log, a free plan that allows a launch. Fallback: Amazon SES when the developer already has AWS or volume makes price decisive. Exit: both accept SMTP, so settings change and code stays.

## Order of work
DNS records first (EML-01), because they take time to spread. Then a real production send (EML-02), then bounce and complaint handling (EML-03), then the queue and templates.

## Rules
- EML-01: lookups return the vendor's SPF entry, the DKIM selector and a DMARC policy. Mistake: records added on the wrong domain level.
- EML-02: the vendor shows the domain verified and a production message reached the developer. Mistake: sending only in test mode.
- EML-03: signed test bounce and complaint events suppress the address and a later send is skipped. Mistake: handling the event without verifying its signature.
- EML-04: transactional mail uses a subdomain. Mistake: sharing the root with marketing.
- EML-05: every send is enqueued with retries. Mistake: sending inside the request.
- EML-06: every template has a plain-text part. Mistake: HTML only.
- EML-07: DMARC moves to quarantine or reject after 30 clean days. Mistake: leaving the policy at none.
- EML-08: replies go to an address someone reads. Mistake: a no-reply address.
- EML-09: development mail is caught locally. Mistake: development using the production key.

## Ask the developer
- Can you add DNS records, or should I give them to whoever can?
- Which address should replies reach?

## Red flags
| Thought | Reality |
|---|---|
| "The API call returned 200, so mail is delivered" | EML-02 needs delivery to a real inbox |
| "Skip DMARC for now" | EML-01 is a MUST rule |
| "Tighten DMARC today" | EML-07 waits for 30 clean days of reports |
