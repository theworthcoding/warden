# vanilla-cookieconsent

| Field | Value |
|---|---|
| Vendor | vanilla-cookieconsent |
| Key | vanilla-cookieconsent |
| Packages | `vanilla-cookieconsent` |
| Names | `CookieConsent`, `data-category` |

## vanilla-cookieconsent-1 Trackers load before consent

| Field | Value |
|---|---|
| What it looks like | The banner shows, yet tracker cookies are already set |
| Why it happens | The library controls only scripts it is told about: a script tag needs the plain-text type and a category attribute, and scripts added by code must wait for consent |
| Rule to follow | Mark every non-essential script that way, or load it from the consent callback |
| How to check | The LEG-03 headless run finds only essential cookies before consent |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | LEG-03 |

## vanilla-cookieconsent-2 Cookies stay after consent is withdrawn

| Field | Value |
|---|---|
| What it looks like | A user withdraws consent and the tracker cookies remain |
| Why it happens | When a category is rejected or its state changes, the library clears the cookies that category lists for automatic clearing |
| Rule to follow | List each category's cookies for automatic clearing |
| How to check | A test accepts, withdraws, and then finds only essential cookies |
| Source | cookieconsent.orestbida.com/reference/configuration-reference.html read 2026-12-22 |
| Not confirmed | that cookies a category does not list stay after consent is withdrawn |
| Date | 2026-12-22 |
