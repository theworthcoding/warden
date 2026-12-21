# Mixpanel

| Field | Value |
|---|---|
| Vendor | Mixpanel |
| Key | mixpanel |
| Packages | `mixpanel-browser`, `mixpanel` |
| Names | `mixpanel` |
| Hosts | `mixpanel.com` |
| Env | `MIXPANEL_` |

## mixpanel-1 European project sent to the default host

| Field | Value |
|---|---|
| What it looks like | Events missing, or data stored in the wrong region |
| Why it happens | Projects with European data residency need the European API host; the SDK default is not it |
| Rule to follow | Set the API host for the project's region |
| How to check | The client config names the host for the data region; the ANA-01 query returns the events |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | ANA-01 |

## mixpanel-2 Every user appears in the server's city

| Field | Value |
|---|---|
| What it looks like | Location reports show one city, the host's |
| Why it happens | Mixpanel places an event by the address that sent it, and server-side events come from the server |
| Rule to follow | Set the event's `ip` property to the client's address on server events |
| How to check | A test server event's location properties are not the host's region |
| Source | docs.mixpanel.com/docs/tracking-best-practices/geolocation read 2026-12-22 |
| Date | 2026-12-22 |

## mixpanel-3 One user shows as two people

| Field | Value |
|---|---|
| What it looks like | Funnels break at sign-up |
| Why it happens | In the Simplified identity system, Mixpanel merges a device id with a user id only when an event carries both; the older Original system has other rules |
| Rule to follow | Check which identity system the project uses; in the Simplified one, identify at sign-up and sign-in, reset at sign-out, and use the same id on the server |
| How to check | The test user's profile shows browser and server events together |
| Source | docs.mixpanel.com/docs/tracking-methods/id-management/identifying-users-simplified read 2026-12-22 |
| Date | 2026-12-22 |
