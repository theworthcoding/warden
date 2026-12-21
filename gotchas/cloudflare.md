# Cloudflare, free plan in front of the app

| Field | Value |
|---|---|
| Vendor | Cloudflare, free plan in front of the app |
| Key | cloudflare |
| Names | `CF-Connecting-IP` |
| Hosts | `cloudflare.com` |
| Env | `CLOUDFLARE_`, `CF_` |

## cloudflare-1 Every visitor has a Cloudflare address

| Field | Value |
|---|---|
| What it looks like | The rate limiter blocks everyone at once or nobody; logs show Cloudflare addresses |
| Why it happens | Proxied requests reach the app from Cloudflare's addresses; the visitor's address is in the `CF-Connecting-IP` header |
| Rule to follow | Read the client address from that header, and trust it only on requests proven to come through your own zone (authenticated origin pulls with a zone certificate, or a tunnel), because Cloudflare's address ranges are shared by every customer |
| How to check | One production log line shows your own address; the SEC-04 test passes through Cloudflare |
| Source | developers.cloudflare.com/support/troubleshooting/restoring-visitor-ips/restoring-original-visitor-ips read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | SEC-04 |

## cloudflare-2 Endless redirect after turning on HTTPS

| Field | Value |
|---|---|
| What it looks like | The browser reports too many redirects |
| Why it happens | In the "flexible" encryption mode Cloudflare talks plain HTTP to the origin, and the app redirects it to HTTPS forever |
| Rule to follow | Use the "full (strict)" mode |
| How to check | The SEC-06 probe passes, and a plain request shows one redirect, not a loop |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | SEC-06 |

## cloudflare-3 Origin reachable around Cloudflare

| Field | Value |
|---|---|
| What it looks like | Attack traffic still reaches the app directly |
| Why it happens | Anyone who finds the origin's address can send requests straight to it, around Cloudflare's protections |
| Rule to follow | Let the origin accept only Cloudflare's traffic for your zone, with authenticated origin pulls using a zone certificate (not available in the Off or Flexible encryption modes) or with a tunnel; keep the app's own limiter and headers either way |
| How to check | A request sent straight to the origin's address, not through Cloudflare, is refused |
| Source | developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull read 2026-12-22 |
| Date | 2026-12-22 |

## cloudflare-4 Signed-in pages served from cache

| Field | Value |
|---|---|
| What it looks like | One user sees another user's page |
| Why it happens | A rule that caches everything also caches HTML that depends on the session |
| Rule to follow | Cache only static fingerprinted files; never cache paths that depend on the session |
| How to check | A signed-in page's response shows Cloudflare's cache status as not a hit |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
