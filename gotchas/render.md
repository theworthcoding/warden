# Render

| Field | Value |
|---|---|
| Vendor | Render |
| Key | render |
| Hosts | `onrender.com`, `render.com` |
| Env | `RENDER_` |
| Tools | `render` |
| Files | `render.yaml` |

## render-1 Deploy times out waiting for a port

| Field | Value |
|---|---|
| What it looks like | The deploy fails, or the service never receives requests |
| Why it happens | A web service must bind to host 0.0.0.0 to receive public traffic, and Render recommends the port in the `PORT` variable |
| Rule to follow | Listen on `PORT` and on all addresses |
| How to check | The deploy log shows the port detected; the health path answers |
| Source | render.com/docs/web-services read 2026-12-22 |
| Date | 2026-12-22 |

## render-2 Files lost on deploy

| Field | Value |
|---|---|
| What it looks like | Uploads and local files disappear after a deploy or restart |
| Why it happens | The filesystem is temporary by default; a service with a persistent disk runs one instance and loses zero-downtime deploys |
| Rule to follow | Store files in object storage |
| How to check | Upload, redeploy, and the file is still served |
| Source | render.com/docs/disks read 2026-12-22 |
| Date | 2026-12-22 |

## render-3 Database reached over the public address

| Field | Value |
|---|---|
| What it looks like | Slow queries and connection errors between app and database |
| Why it happens | Each database has an internal and an external address; the external one goes over the internet and may be restricted |
| Rule to follow | Use the internal address from services in the same region |
| How to check | The app's database variable holds the internal address |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
