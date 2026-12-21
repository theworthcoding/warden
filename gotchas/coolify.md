# Coolify on a rented server

| Field | Value |
|---|---|
| Vendor | Coolify on a rented server |
| Key | coolify |
| Hosts | `coolify.io` |
| Env | `COOLIFY_` |

## coolify-1 Data lost on redeploy

| Field | Value |
|---|---|
| What it looks like | Files or a database reset after a deploy |
| Why it happens | Containers are replaced on every deploy; only declared persistent storage survives |
| Rule to follow | Declare persistent storage for every path that holds data; keep uploads in object storage |
| How to check | Write a file, redeploy, and the file is still there |
| Source | coolify.io/docs/applications/configuration/persistent-storage read 2026-12-22 |
| Date | 2026-12-22 |

## coolify-2 Ports open despite the firewall

| Field | Value |
|---|---|
| What it looks like | The database answers from the internet although UFW on the server blocks its port |
| Why it happens | Docker adds its own NAT and iptables rules for published container ports, and these can bypass the rules UFW creates |
| Rule to follow | Do not publish database or app ports on the host; let Coolify's proxy route web traffic; use the provider's network firewall |
| How to check | From another machine, a connection to the database port is refused |
| Source | coolify.io/docs/llms-full/core/infrastructure/servers-1.txt read 2026-12-22 |
| Date | 2026-12-22 |

## coolify-3 Backups stay on the same server

| Field | Value |
|---|---|
| What it looks like | The server dies and its backups with it |
| Why it happens | Scheduled database backups are kept on the server unless an S3-compatible destination is set |
| Rule to follow | Point backups at the R2 bucket; the CI dump of SHIP-05 stays the main backup |
| How to check | The bucket listing shows a recent backup file |
| Source | coolify.io/docs/databases/backups read 2026-12-22 |
| Date | 2026-12-22 |
