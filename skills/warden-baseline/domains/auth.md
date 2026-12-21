# Domain: auth

## Pick
Pick: the stack's standard auth library (Laravel starter kit with Fortify, Devise on Rails, django-allauth on Django, Better Auth on Next.js and SvelteKit). Reason: users live in the app's own database, with no per-user bill. Fallback: WorkOS AuthKit when the stack has no maintained library or business customers need single sign-on within three months. Exit: users and password hashes are in the app's database.

## Order of work
Library first and its five flows (AUTH-01), then hashing and sessions (AUTH-02, AUTH-05), then the burst limit (AUTH-03), then per-resource access tests (AUTH-04). SHOULD rules last.

## Rules
- AUTH-01: all five flows run through the library and an end-to-end test walks them. Mistake: a hand-written reset or verification route beside the library.
- AUTH-02: stored passwords carry an argon2id, bcrypt or scrypt marker. Mistake: asserting on the config and not on a stored value.
- AUTH-03: ten wrong sign-ins end in 429 or a lockout. Mistake: the limiter is off in the test environment, so the test never sees it.
- AUTH-04: for each resource type, another user's record answers 403 or 404. Mistake: testing one resource and calling the rest covered.
- AUTH-05: the production cookie shows Secure, HttpOnly and SameSite. Mistake: checking the local cookie.
- AUTH-06: a user enrols a second factor and signs in with it. Mistake: enrolment works but sign-in never asks.
- AUTH-07: a password change ends older sessions. Mistake: ending only the current one.
- AUTH-08: known and unknown addresses get the same answer. Mistake: the reset form says "not found".
- AUTH-09: every non-public route refuses a signed-out request. Mistake: allow-by-default route groups.
- AUTH-10: one outside provider signs in, in test mode. Mistake: a second user table for it.
- AUTH-11: recent sign-ins show on the account screen. Mistake: storing them without a screen.

## Ask the developer
- Which outside identity provider, if any, do your customers already use?
- Do business customers need single sign-on in the next three months?

## Red flags
| Thought | Reality |
|---|---|
| "I will write the login myself, it is simple" | The library is the pick. Hand-written auth is where takeovers start |
| "The local cookie looks right" | AUTH-05 is proven against production |
| "One resource test is enough" | The rule says each resource type |
