# Domain: security

## Pick
Pick: gitleaks on commit and in CI, OSV-Scanner in CI, and the stack's own rate limiter, security headers and anti-forgery protection. Reason: framework settings and free scanners. Fallback: Cloudflare Free in front of the app when the stack has no limiter or the app is attacked. Exit: open-source tools; a DNS change removes Cloudflare.

## Order of work
Scan and ignore rules (SEC-01 to SEC-03, SEC-07), then limiter and headers (SEC-04, SEC-05), then production rules (SEC-06, SEC-08). Form and upload rules during the product stage.

## Rules
- SEC-01: the scan over full history is clean. Mistake: scanning only the working tree.
- SEC-02: secrets files are ignored and an example file lists names only. Mistake: values in the example.
- SEC-03: the scan runs on every commit and in CI. Mistake: a hook that exists but is not installed.
- SEC-04: a burst past the limit gets 429. Mistake: limiting by proxy address.
- SEC-05: four headers on the home page: policy, no-sniff, framing, referrer. Mistake: a policy so loose it allows anything.
- SEC-06: plain HTTP redirects and HTTPS carries the strict transport header. Mistake: checking staging.
- SEC-07: the dependency scan passes in CI. Mistake: ignoring findings to go green.
- SEC-08: a missing path on production shows no debug marker. Mistake: debug mode left on.
- SEC-09: a post without a token is refused. Mistake: exempting routes for convenience.
- SEC-10: hostile input gets a server-side validation error. Mistake: client checks only.
- SEC-11: update alerts are on. Mistake: assuming the default.
- SEC-12: oversized and wrong-type uploads are refused. Mistake: trusting the file extension.
- SEC-13: sign-up without a challenge token is refused. Mistake: the widget shows but the server ignores it.
- SEC-14 to SEC-16: contact file, static analysis, edge rules. Mistake: adding them before the MUST rules hold.

## Ask the developer
- Does the app take file uploads?
- Is the app behind a proxy, and which one?

## Red flags
| Thought | Reality |
|---|---|
| "Read the env file to check a name" | The example file has the names. Never read the secrets file |
| "The scan found nothing in the latest commit" | SEC-01 means the full history |
| "Turn the policy off, the widget breaks" | Narrow the policy and prove SEC-05 again |
