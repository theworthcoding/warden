# gitleaks

| Field | Value |
|---|---|
| Vendor | gitleaks |
| Key | gitleaks |
| Tools | `gitleaks` |
| Files | `.gitleaks.toml`, `.gitleaksignore` |

## gitleaks-1 CI scans one commit

| Field | Value |
|---|---|
| What it looks like | The CI scan is green while an old commit holds a secret |
| Why it happens | CI checkouts fetch only the latest commit by default, so a history scan sees one commit |
| Rule to follow | Fetch the full history in the scanning job |
| How to check | The CI log's line of commits scanned shows more than one |
| Source | github.com/actions/checkout (README) read 2026-12-22 |
| Date | 2026-12-22 |

## gitleaks-2 Commands from older examples

| Field | Value |
|---|---|
| What it looks like | The commit hook or CI step runs a subcommand the installed version deprecated, or scans the wrong thing |
| Why it happens | Version 8.19.0 deprecated the older scan subcommands in favour of ones split by source (git history, a folder, standard input); examples online mix both |
| Rule to follow | Use the installed version's help to choose the subcommand for history and for staged changes |
| How to check | The commit hook output shows the scanner line (SEC-03) and the command matches the installed version's help |
| Source | github.com/gitleaks/gitleaks (README) read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | SEC-03 |

## gitleaks-3 Deleting the secret does not clear the finding

| Field | Value |
|---|---|
| What it looks like | SEC-01 keeps failing after the line was removed |
| Why it happens | The secret is still in history, and removal does not make it safe: it was already pushed |
| Rule to follow | Rotate the secret, then add the finding's fingerprint to the ignore file |
| How to check | The developer confirms that each fingerprint in the ignore file belongs to a rotated secret; the SEC-01 scan over full history passes |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | SEC-01 |
