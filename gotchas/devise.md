# Devise

| Field | Value |
|---|---|
| Vendor | Devise |
| Key | devise |
| Packages | `devise` |
| Names | `Devise`, `devise_for` |
| Files | `config/initializers/devise.rb` |

## devise-1 Lockout and confirmation are off

| Field | Value |
|---|---|
| What it looks like | Unlimited wrong passwords; unconfirmed users sign in |
| Why it happens | The lockable and confirmable modules are optional, absent from the generated model, and need their own database columns |
| Rule to follow | Add both modules to the model and their columns in a migration |
| How to check | The model's devise line lists both modules; the AUTH-03 test sees a lockout or 429 |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | AUTH-03 |

## devise-2 Forms reveal which emails are registered

| Field | Value |
|---|---|
| What it looks like | Reset and confirmation pages say the email was not found |
| Why it happens | Paranoid mode is off by default |
| Rule to follow | Turn paranoid mode on in the Devise initializer |
| How to check | The AUTH-08 test compares answers for a known and an unknown address |
| Source | github.com/heartcombo/devise/blob/main/lib/devise.rb read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | AUTH-08 |

## devise-3 Sign-out link does nothing or errors

| Field | Value |
|---|---|
| What it looks like | Clicking "sign out" gives a routing error or keeps the session |
| Why it happens | Sign-out expects an HTTP DELETE by default, and a plain link sends GET |
| Rule to follow | Sign out with a button or a link that sends DELETE |
| How to check | A test signs out through the real page and the next request is signed out |
| Source | github.com/heartcombo/devise/blob/main/lib/devise.rb read 2026-12-22 |
| Date | 2026-12-22 |
