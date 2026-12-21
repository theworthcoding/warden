# WorkOS AuthKit

| Field | Value |
|---|---|
| Vendor | WorkOS AuthKit |
| Key | workos |
| Packages | `@workos-inc/`, `workos/workos-php`, `workos` |
| Hosts | `workos.com` |
| Env | `WORKOS_` |

## workos-1 Redirect address rejected

| Field | Value |
|---|---|
| What it looks like | Sign-in fails with a redirect address mismatch on one environment |
| Why it happens | The callback address the app sends must match a redirect address configured in the dashboard of the matching WorkOS environment |
| Rule to follow | Add each environment's callback address on the Redirects tab of that environment |
| How to check | A sign-in round trip succeeds on every deployed address |
| Source | workos.com/docs/authkit/nextjs read 2026-12-22 |
| Not confirmed | that the match is exact in scheme, host, port and path; the same page allows wildcards in redirect addresses other than the default one |
| Date | 2026-12-22 |

## workos-2 Staging keys in production

| Field | Value |
|---|---|
| What it looks like | Real users appear in the staging environment, or production sign-in fails |
| Why it happens | Staging and production are separate environments with their own API key and client id |
| Rule to follow | Keep the key and client id per environment in the host's secret store |
| How to check | The production environment's dashboard shows the test sign-in user |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## workos-3 Everyone signed out, or sessions rejected

| Field | Value |
|---|---|
| What it looks like | Sessions fail at start, or every user is signed out after a config change |
| Why it happens | The session cookie is encrypted with a cookie password that must be at least 32 characters; changing it voids every session |
| Rule to follow | Generate a long random cookie password per environment and keep it stable; change it only on purpose |
| How to check | The variable's name is in the example env file; the developer confirms its length without printing it |
| Source | workos.com/docs/authkit/nextjs read 2026-12-22 |
| Not confirmed | that changing the cookie password ends every session |
| Date | 2026-12-22 |
