# Railway

| Field | Value |
|---|---|
| Vendor | Railway |
| Key | railway |
| Hosts | `railway.app`, `railway.internal`, `railway.com` |
| Env | `RAILWAY_` |
| Tools | `railway` |
| Files | `railway.json`, `railway.toml` |

## railway-1 Deployed app never answers

| Field | Value |
|---|---|
| What it looks like | The deploy succeeds and the address returns an application error |
| Why it happens | Railway injects a `PORT` variable for the app to listen on; an app on a fixed port is unreachable |
| Rule to follow | Listen on `PORT` and on all addresses |
| How to check | The deploy log shows the app listening on the given port; the health path answers (OPS-01) |
| Source | docs.railway.com/deployments/healthchecks read 2026-12-22 |
| Not confirmed | that an app listening on localhost only is unreachable |
| Date | 2026-12-22 |
| Rules | OPS-01 |

## railway-2 Uploaded files vanish after a deploy

| Field | Value |
|---|---|
| What it looks like | Files that worked yesterday return 404 |
| Why it happens | Each deploy starts a fresh container; only a mounted volume keeps files |
| Rule to follow | Store uploads in object storage, or on a volume for data that must stay |
| How to check | Upload a file, redeploy, and the file is still served |
| Source | railway.com/features/volumes read 2026-12-22 |
| Not confirmed | that each deploy starts with a fresh filesystem |
| Date | 2026-12-22 |

## railway-3 Database unreachable during the build

| Field | Value |
|---|---|
| What it looks like | Migrations fail in the build step with a host not found |
| Why it happens | Private networking exists only at run time, not during the build |
| Rule to follow | Run migrations in the pre-deploy or start step, never in the build |
| How to check | The build log has no database connection; the deploy log shows the migration step (SHIP-04) |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | SHIP-04 |

## railway-4 Database traffic billed as egress

| Field | Value |
|---|---|
| What it looks like | Usage cost rises with traffic between app and database |
| Why it happens | The public database address sends traffic over the public network, which counts as egress |
| Rule to follow | Use the private database address between services; use the public one only from outside, such as the CI backup job |
| How to check | Service variables reference the private address |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
