# shadcn/ui

| Field | Value |
|---|---|
| Vendor | shadcn/ui |
| Key | shadcn-ui |
| Packages | `shadcn` |
| Names | `@/components/ui/` |
| Tools | `shadcn` |
| Files | `components.json` |

## shadcn-ui-1 Local edits overwritten

| Field | Value |
|---|---|
| What it looks like | A component loses its changes after "updating" it |
| Why it happens | Components are copied into the repository; adding one again replaces the local file when the overwrite is confirmed or the overwrite flag is given |
| Rule to follow | Commit before adding a component again, never pass the overwrite or skip-confirmation flag by habit, and review the diff; keep heavy changes in a wrapper component |
| How to check | The git diff after any add command is read before commit |
| Source | ui.shadcn.com/docs/cli read 2026-12-22 |
| Date | 2026-12-22 |

## shadcn-ui-2 Old command line name

| Field | Value |
|---|---|
| What it looks like | Install commands fail or pull an outdated generator |
| Why it happens | The command line tool's package was renamed to `shadcn`; older guides use the earlier name |
| Rule to follow | Use the `shadcn` package for every add and init |
| How to check | Scripts and docs in the repository name only `shadcn` |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |

## shadcn-ui-3 Dialog without a title

| Field | Value |
|---|---|
| What it looks like | A console warning about a missing title; screen readers announce an unnamed dialog |
| Why it happens | The dialog is built on a primitive that requires a title element for its accessible name |
| Rule to follow | Give every dialog a title, visually hidden if the design has none |
| How to check | The console shows no missing-title warning; the axe run on a page with an open dialog passes |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
