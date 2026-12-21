# OSV-Scanner

| Field | Value |
|---|---|
| Vendor | OSV-Scanner |
| Key | osv-scanner |
| Tools | `osv-scanner` |
| Files | `osv-scanner.toml` |

## osv-scanner-1 Green with nothing scanned

| Field | Value |
|---|---|
| What it looks like | The scan passes on a project with known vulnerable packages |
| Why it happens | It reads lock files; with no committed lock file, or one in a folder the scan does not reach, nothing is scanned |
| Rule to follow | Commit lock files and scan recursively from the repository root |
| How to check | The CI output lists each lock file and a package count above zero |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## osv-scanner-2 Step disabled over one low finding

| Field | Value |
|---|---|
| What it looks like | The scan fails on a low-severity issue with no fix, and someone removes the step |
| Why it happens | It fails on any known vulnerability, whatever its severity |
| Rule to follow | Ignore that one vulnerability in the scanner's configuration file with an entry carrying its id, a reason and an expiry date, as the configuration page (google.github.io/osv-scanner/configuration) describes; never remove the step |
| How to check | Every ignore entry in the config has a reason and a date; the CI step exists (SEC-07) |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
| Rules | SEC-07 |
