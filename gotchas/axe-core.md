# axe-core

| Field | Value |
|---|---|
| Vendor | axe-core |
| Key | axe-core |
| Packages | `axe-core`, `@axe-core/`, `jest-axe` |
| Names | `axe-core`, `AxeBuilder` |
| Tools | `axe` |

## axe-core-1 A clean run taken as accessible

| Field | Value |
|---|---|
| What it looks like | UI-02 passes, yet keyboard users cannot finish sign-up |
| Why it happens | Automated rules find only part of accessibility problems, on average 57 percent of WCAG issues by axe's own figure, and leave others for manual review |
| Rule to follow | Keep the keyboard tests (UI-03, UI-06) beside the axe run |
| How to check | A keyboard-only test exists for each form |
| Source | github.com/dequelabs/axe-core (README) read 2026-12-22 |
| Date | 2026-12-22 |

## axe-core-2 Hidden states never scanned

| Field | Value |
|---|---|
| What it looks like | Errors appear only in dialogs, menus or error states |
| Why it happens | axe checks what is rendered at the moment of the scan |
| Rule to follow | Open each dialog, menu and error state before scanning it, and scan signed-in pages after signing in |
| How to check | The test opens the state before calling the scan; UI-02 covers the main signed-in page |
| Source | github.com/dequelabs/axe-core/blob/develop/doc/API.md read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | UI-02 |

## axe-core-3 Undecided results ignored

| Field | Value |
|---|---|
| What it looks like | Problems axe could not decide on are never fixed |
| Why it happens | Items axe cannot decide are reported apart from violations, as incomplete, for a person to review |
| Rule to follow | Review the incomplete list once per page and fix or note each item |
| How to check | The test prints the incomplete count per page |
| Source | github.com/dequelabs/axe-core/blob/develop/doc/API.md read 2026-12-22 |
| Date | 2026-12-22 |
