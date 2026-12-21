# django-allauth

| Field | Value |
|---|---|
| Vendor | django-allauth |
| Key | django-allauth |
| Packages | `django-allauth` |
| Names | `allauth`, `ACCOUNT_EMAIL_VERIFICATION` |

## django-allauth-1 Email verification is optional

| Field | Value |
|---|---|
| What it looks like | Users sign in without ever verifying their address |
| Why it happens | The email verification setting defaults to "optional" |
| Rule to follow | Set it to "mandatory" |
| How to check | Search settings for the value; the AUTH-01 test signs in an unverified user and is refused |
| Source | docs.allauth.org/en/latest/account/configuration.html read 2026-12-22 |
| Not confirmed | that "optional" lets a user who never verified sign in |
| Date | 2026-12-22 |
| Rules | AUTH-01 |

## django-allauth-2 Settings from older versions

| Field | Value |
|---|---|
| What it looks like | Deprecation warnings at start, or a setting seems ignored |
| Why it happens | Version 65 renamed several account settings, for example the authentication method and required-field settings became login methods and sign-up fields; tutorials and model memory use the old names |
| Rule to follow | Use only the setting names of the installed version's documentation |
| How to check | Run the system check and read every warning; search settings for the old names |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
