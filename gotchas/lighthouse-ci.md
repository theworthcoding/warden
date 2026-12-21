# Lighthouse CI

| Field | Value |
|---|---|
| Vendor | Lighthouse CI |
| Key | lighthouse-ci |
| Packages | `@lhci/cli` |
| Tools | `lhci`, `lighthouse` |
| Files | `lighthouserc.json`, `lighthouserc.js`, `.lighthouserc.json` |

## lighthouse-ci-1 Budget step never fails

| Field | Value |
|---|---|
| What it looks like | Pages got slower and CI stayed green |
| Why it happens | It fails the build only on assertions set to error; with none, or only warnings, it passes whatever the score |
| Rule to follow | Configure error-level assertions for the three PERF-01 numbers |
| How to check | Set one budget to an impossible value once: the CI step fails |
| Source | github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md read 2026-12-22 |
| Date | 2026-12-22 |

## lighthouse-ci-2 Budget fails at random

| Field | Value |
|---|---|
| What it looks like | The same commit passes and fails on reruns |
| Why it happens | One run's numbers vary; three runs is the default, but assertions use the optimistic aggregation unless another method is set |
| Rule to follow | Keep three or more runs per page and set the median aggregation method explicitly |
| How to check | The config sets at least three runs and the median aggregation method |
| Source | github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md read 2026-12-22 |
| Not confirmed | that one run varies a lot on shared CI machines |
| Date | 2026-12-22 |

## lighthouse-ci-3 The wrong page is measured

| Field | Value |
|---|---|
| What it looks like | Numbers look unrealistic, or the report shows the sign-in page |
| Why it happens | A development server serves unminified code, and a page behind sign-in redirects, so the audit measures the sign-in page |
| Rule to follow | Audit a production build; audit public pages, or script a sign-in first |
| How to check | Each report's final address equals the requested address |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
