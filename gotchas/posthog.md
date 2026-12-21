# PostHog

| Field | Value |
|---|---|
| Vendor | PostHog |
| Key | posthog |
| Packages | `posthog-js`, `posthog-node`, `posthog-php`, `posthog-ruby`, `posthog` |
| Names | `posthog`, `PostHog` |
| Hosts | `posthog.com` |
| Env | `POSTHOG_`, `NEXT_PUBLIC_POSTHOG_` |

## posthog-1 Server events lost

| Field | Value |
|---|---|
| What it looks like | Events sent from jobs, commands or serverless functions never arrive |
| Why it happens | Server SDKs queue events and send them in the background; a process that exits first drops the queue |
| Rule to follow | Shut the client down before a command or job process exits, and flush it before a serverless handler returns |
| How to check | Run the code path in a one-off command, then the ANA-01 query finds the event |
| Source | posthog.com/docs/libraries/node read 2026-12-22 |
| Not confirmed | the same behaviour in SDKs other than Node |
| Date | 2026-12-22 |
| Rules | ANA-01 |

## posthog-2 One user shows as two people

| Field | Value |
|---|---|
| What it looks like | Browser and server events for the same user sit on different persons; funnels break at sign-up |
| Why it happens | Browser events carry an anonymous id until the browser calls identify with the permanent id that the server also uses |
| Rule to follow | Identify with the internal id at sign-up and sign-in, reset at sign-out, and use the same id on the server |
| How to check | The test user's person in PostHog shows both browser and server events |
| Source | posthog.com/docs/libraries/js/usage read 2026-12-22 |
| Date | 2026-12-22 |

## posthog-3 Events sent to the wrong region

| Field | Value |
|---|---|
| What it looks like | Code runs without errors but no events appear |
| Why it happens | The SDKs default to the United States cloud; a project created in the European Union needs the European host |
| Rule to follow | Set the host explicitly to the region of the project, which follows the constitution's data region |
| How to check | The client config names the host for the data region; the ANA-01 query returns the test events |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | ANA-01 |

## posthog-4 Cookies set before consent

| Field | Value |
|---|---|
| What it looks like | The LEG-03 check finds PostHog keys in cookies or storage on first load |
| Why it happens | The browser library stores its id in a cookie and local storage by default |
| Rule to follow | Turn on cookieless mode or memory-only persistence, as the legal pick assumes |
| How to check | The LEG-03 headless run shows no PostHog cookie or storage key before consent |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | LEG-03 |

## posthog-5 Every flag check is a network call

| Field | Value |
|---|---|
| What it looks like | Pages slow down and the flag request allowance runs out |
| Why it happens | Without local evaluation, every server-side flag check sends a request to PostHog. With it, the SDK still polls PostHog on a timer, and a flag it cannot resolve locally still causes a request |
| Rule to follow | Turn on local evaluation with a project secret key (older SDK versions call it a personal API key), or check each flag once per request |
| How to check | Log outbound calls during one request that checks two flags the SDK can resolve locally: neither check sends a request to PostHog |
| Source | posthog.com/docs/feature-flags/local-evaluation read 2026-12-22 |
| Date | 2026-12-22 |
