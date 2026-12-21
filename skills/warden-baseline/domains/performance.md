# Domain: performance

## Pick
Pick: Lighthouse CI budgets in the pipeline, plus the stack's own guard against one query per row. Reason: a budget that fails the build is the practice that survives a busy week. Fallback: Lighthouse run by hand before each release when CI cannot run a browser. Exit: open-source tools. Default budget: largest contentful paint 2.5 seconds, layout shift 0.1, blocking time 200 milliseconds, simulated mobile.

## Order of work
Query-count test on the main list (PERF-02) while building, cache and compression at deploy (PERF-03), the CI budget at surface (PERF-01), then the SHOULD rules.

## Rules
- PERF-01: CI fails when the home or sign-up page breaks the budget, and the summary shows three numbers. Mistake: a budget step that only warns.
- PERF-02: the main list runs the same query count with 2 rows and 20. Mistake: testing with one row.
- PERF-03: a fingerprinted file linked from the production home page is compressed with a cache lifetime of 30 days or more. Mistake: checking an unhashed file.
- PERF-04: list endpoints return bounded pages. Mistake: a limit of ten thousand.
- PERF-05: filter and join columns of the three main queries use an index in the plan. Mistake: indexing by guess.
- PERF-06: email, vendor calls and exports are enqueued. Mistake: a queue call that waits for the result.
- PERF-07: images have sizes, load lazily below the first screen, use a modern format. Mistake: lazy-loading the main image.
- PERF-08: an alert fires when the slowest 5 percent exceed one second for ten minutes. Mistake: alerting on the average.
- PERF-09, PERF-10: a content delivery network and a ten-times sign-up load test. Mistake: adding them before the MUST rules hold.

## Ask the developer
- Which two pages matter most for first impressions?
- Is a headless browser allowed in CI?

## Red flags
| Thought | Reality |
|---|---|
| "I will loosen the budget so CI passes" | Fix the page, or the developer changes the number |
| "It is fast on my machine" | The budget runs on the simulated mobile profile |
| "Ten rows is enough to test the list" | PERF-02 compares two counts |
