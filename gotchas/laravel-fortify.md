# Laravel starter kit with Fortify

| Field | Value |
|---|---|
| Vendor | Laravel starter kit with Fortify |
| Key | laravel-fortify |
| Packages | `laravel/fortify` |
| Names | `Laravel\Fortify`, `MustVerifyEmail` |
| Files | `config/fortify.php`, `FortifyServiceProvider.php` |

## laravel-fortify-1 Email verification sent but not enforced

| Field | Value |
|---|---|
| What it looks like | Users who never clicked the link use the app normally |
| Why it happens | The verification feature sends the mail, but nothing blocks unverified users unless the user model implements the email verification contract and signed-in routes carry the `verified` middleware |
| Rule to follow | Implement the contract on the user model and put `verified` on every signed-in route group |
| How to check | Search the route files for groups with `auth` and without `verified`; the AUTH-01 test signs in an unverified user and expects the verification notice |
| Source | laravel.com/docs/verification read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | AUTH-01 |

## laravel-fortify-2 Session cookie not Secure in production

| Field | Value |
|---|---|
| What it looks like | The production session cookie lacks the Secure attribute |
| Why it happens | The session config reads the secure flag from an environment variable that is unset by default, which means off |
| Rule to follow | Set the session secure cookie variable to true in production's environment |
| How to check | The AUTH-05 cookie line from production shows Secure |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | AUTH-05 |

## laravel-fortify-3 Sign-in throttle counts the proxy

| Field | Value |
|---|---|
| What it looks like | Behind the host's proxy, one attacker never hits the limit, or all users hit it together |
| Why it happens | Laravel takes the client address from the connection unless trusted proxies are configured; behind a proxy every request comes from the proxy |
| Rule to follow | Configure trusted proxies for the host's proxy so the client address comes from the forwarded header |
| How to check | Log the request's client address on one production request and compare it with your own; the AUTH-03 test passes against production |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | AUTH-03 |
