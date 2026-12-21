# UptimeRobot

| Field | Value |
|---|---|
| Vendor | UptimeRobot |
| Key | uptimerobot |
| Hosts | `uptimerobot.com` |
| Env | `UPTIMEROBOT_` |

## uptimerobot-1 Monitor says up while the app is broken

| Field | Value |
|---|---|
| What it looks like | Customers report errors and the monitor is green |
| Why it happens | By default an HTTP monitor counts any 2xx or 3xx answer as up, so an error page served with 200 passes |
| Rule to follow | Point the monitor at the health path, which fails when the database is unreachable, or use a keyword monitor that checks the page's content |
| How to check | The monitor's address is the production health path (OPS-02) |
| Source | uptimerobot.com/knowledge-hub/monitoring/what-is-http-monitoring read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | OPS-02 |

## uptimerobot-2 Down, and nobody told

| Field | Value |
|---|---|
| What it looks like | The monitor recorded downtime but no alert arrived |
| Why it happens | Alerts go only to the contacts attached to each monitor |
| Rule to follow | Attach the alert contact to every monitor and send a test |
| How to check | The OPS-03 test alert from this monitor arrives |
| Source | uptimerobot.com/knowledge-hub/monitoring/downtime-alerts-guide read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | OPS-03 |
