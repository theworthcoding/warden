# Cloudflare R2

| Field | Value |
|---|---|
| Vendor | Cloudflare R2 |
| Key | cloudflare-r2 |
| Hosts | `r2.cloudflarestorage.com`, `r2.dev` |
| Env | `R2_`, `CLOUDFLARE_R2_` |
| Tools | `wrangler`, `rclone` |

## cloudflare-r2-1 S3 tools cannot connect

| Field | Value |
|---|---|
| What it looks like | Uploads fail with region or endpoint errors |
| Why it happens | R2 speaks the S3 protocol but needs its account-specific endpoint and the region value `auto` |
| Rule to follow | Configure the account endpoint and region `auto` in every S3 client |
| How to check | Listing the bucket from the backup job succeeds |
| Source | developers.cloudflare.com/r2/api/s3/api read 2026-12-22 |
| Date | 2026-12-22 |

## cloudflare-r2-2 Backups readable by anyone

| Field | Value |
|---|---|
| What it looks like | Dump files can be downloaded without credentials |
| Why it happens | Turning on the bucket's public development address makes every object readable by name |
| Rule to follow | Keep the backup bucket private; never turn on public access for it |
| How to check | A request for an object address without credentials is refused |
| Source | developers.cloudflare.com/r2/buckets/public-buckets read 2026-12-22 |
| Date | 2026-12-22 |

## cloudflare-r2-3 Storage fills up

| Field | Value |
|---|---|
| What it looks like | The bucket passes the free 10 GB-month and starts to cost money |
| Why it happens | Nothing deletes old dumps unless a lifecycle rule does |
| Rule to follow | Add a lifecycle rule that deletes dumps after the retention period, 30 days by default |
| How to check | The bucket shows the rule; the listing shows nothing older than the period (SHIP-05) |
| Source | developers.cloudflare.com/r2/buckets/object-lifecycles and developers.cloudflare.com/r2/pricing read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | SHIP-05 |

## cloudflare-r2-4 Secret access key lost

| Field | Value |
|---|---|
| What it looks like | The access key exists but its secret cannot be found |
| Why it happens | The S3 secret is shown once, when the API token is created |
| Rule to follow | The developer stores the secret in the CI secret store at creation; the agent never sees it |
| How to check | The CI secret names exist; the backup job lists the bucket |
| Source | developers.cloudflare.com/r2/api/tokens read 2026-12-22 |
| Date | 2026-12-22 |
