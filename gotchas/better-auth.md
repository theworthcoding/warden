# Better Auth

| Field | Value |
|---|---|
| Vendor | Better Auth |
| Key | better-auth |
| Packages | `better-auth` |
| Names | `better-auth`, `betterAuth` |
| Env | `BETTER_AUTH_` |

## better-auth-1 Rate limit never fires in tests

| Field | Value |
|---|---|
| What it looks like | The AUTH-03 test sends ten wrong sign-ins and gets no 429 |
| Why it happens | The built-in limiter is on only in production by default, so tests never see it, and it keeps its counts in memory by default |
| Rule to follow | Turn the limiter on explicitly in the test setup; where more than one instance runs, keep counts in the database or a shared store |
| How to check | The AUTH-03 test passes with the limiter enabled on purpose; the config names a store other than memory where more than one instance runs |
| Source | better-auth.com/docs/concepts/rate-limit read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | AUTH-03 |

## better-auth-2 Wrong base address or secret in production

| Field | Value |
|---|---|
| What it looks like | The app fails at start in production, callbacks go to the wrong address, or every session dies after a deploy |
| Why it happens | When not set in the options, the base address and the secret come from environment variables; in production a missing secret throws an error |
| Rule to follow | Set both explicitly in the host's secret store for each environment and keep the secret stable |
| How to check | The example env file names both; a production sign-in round trip succeeds after a redeploy |
| Source | better-auth.com/docs/reference/options read 2026-12-22 |
| Not confirmed | that changing the secret ends every session |
| Date | 2026-12-22 |

## better-auth-3 Plugin tables missing

| Field | Value |
|---|---|
| What it looks like | After adding two-factor or organisations, errors about missing tables or columns |
| Why it happens | Plugins add schema; the CLI's migrate command applies it only with the built-in Kysely adapter, and with any other adapter the generate command writes it for the ORM's own migration tool to apply |
| Rule to follow | After adding or upgrading a plugin, run migrate on the Kysely adapter, or generate then the ORM's migration on any other, and commit the migration |
| How to check | Migration files contain the plugin's tables; the AUTH-06 test passes on a fresh database |
| Source | better-auth.com/docs/concepts/cli read 2026-12-22 |
| Not confirmed | that a plugin change needs the schema step run again |
| Date | 2026-12-22 |
| Rules | AUTH-06 |

## better-auth-4 Requests rejected for their origin

| Field | Value |
|---|---|
| What it looks like | Sign-in works on the main address but fails on another, such as a preview address |
| Why it happens | By default only the app's base address is trusted; any other address must be added as a trusted origin |
| Rule to follow | List every address the app is served from as a trusted origin |
| How to check | A sign-in from each deployed address succeeds |
| Source | better-auth.com/docs/reference/options read 2026-12-22 |
| Date | 2026-12-22 |
