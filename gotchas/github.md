# GitHub Actions and repository settings

| Field | Value |
|---|---|
| Vendor | GitHub Actions and repository settings |
| Key | github |
| Names | `GITHUB_TOKEN` |
| Env | `GITHUB_` |
| Tools | `gh` |
| Files | `.github/workflows/`, `.github/dependabot.yml` |

## github-1 History scans see one commit

| Field | Value |
|---|---|
| What it looks like | Tools that read history report nothing in CI |
| Why it happens | The checkout step fetches only the latest commit by default |
| Rule to follow | Fetch full history in every job that reads history |
| How to check | The scanner's log shows more than one commit scanned |
| Source | github.com/actions/checkout (README) read 2026-12-22 |
| Date | 2026-12-22 |

## github-2 The nightly job stops without a word

| Field | Value |
|---|---|
| What it looks like | Backups stop, and nobody notices |
| Why it happens | Scheduled workflows run in UTC on the default branch only, can be delayed or skipped when GitHub is busy, and in public repositories are disabled after 60 days without activity |
| Rule to follow | Report every scheduled job to a heartbeat monitor (OPS-05) |
| How to check | The heartbeat monitor exists and shows a recent check-in; the workflow is listed as active |
| Source | docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows read 2026-12-22 |
| Date | 2026-12-22 |

## github-3 Untrusted code run with secrets

| Field | Value |
|---|---|
| What it looks like | A pull request from a stranger can read the repository's secrets |
| Why it happens | Pull requests from forks get no secrets, so people switch to the target-branch trigger, which runs with secrets |
| Rule to follow | Never check out and run pull request code in a job triggered on the target branch; jobs that need secrets run on pushes to protected branches |
| How to check | Search workflows for the target-branch pull request trigger |
| Source | docs.github.com/en/actions/reference/security/securely-using-pull_request_target read 2026-12-22 |
| Date | 2026-12-22 |

## github-4 A workflow does not start after an automated push

| Field | Value |
|---|---|
| What it looks like | A job pushes a commit or tag and the next workflow never runs |
| Why it happens | Events caused by the default workflow token do not start new workflow runs; manually dispatched and repository-dispatched runs are the exceptions and still start |
| Rule to follow | Chain workflows with reusable workflows or job dependencies, or use a separate token when one must start another |
| How to check | The chained workflow's last run follows the triggering run |
| Source | docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow read 2026-12-22 |
| Date | 2026-12-22 |

## github-5 A third-party action changes under you

| Field | Value |
|---|---|
| What it looks like | A pinned version tag suddenly runs different code |
| Why it happens | A tag can be moved or deleted by anyone who gains access to the action's repository |
| Rule to follow | Pin third-party actions to a full commit hash |
| How to check | Search workflow files for third-party actions not pinned to a 40-character hash |
| Source | docs.github.com/en/actions/reference/security/secure-use read 2026-12-22 |
| Date | 2026-12-22 |
