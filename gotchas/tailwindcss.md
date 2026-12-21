# Tailwind CSS

| Field | Value |
|---|---|
| Vendor | Tailwind CSS |
| Key | tailwindcss |
| Packages | `tailwindcss`, `@tailwindcss/` |
| Names | `tailwindcss` |
| Files | `tailwind.config.js`, `tailwind.config.ts` |

## tailwindcss-1 Classes missing in production

| Field | Value |
|---|---|
| What it looks like | A colour or size works in one place and is absent in another |
| Why it happens | Tailwind generates only class names it finds written out in full in the source; names assembled from pieces at run time are never generated |
| Rule to follow | Write every class name in full, for example map each state to a complete class string |
| How to check | Search templates for class names built by joining strings or interpolation |
| Source | tailwindcss.com/docs/detecting-classes-in-source-files read 2026-12-22 |
| Date | 2026-12-22 |

## tailwindcss-2 Setup from the wrong major version

| Field | Value |
|---|---|
| What it looks like | The build has no styles, or the design tokens are ignored |
| Why it happens | Version 4 is configured in the CSS file and no longer detects a JavaScript config on its own; version 3 instructions (a config file and `@tailwind` directives) do not apply, and the reverse |
| Rule to follow | Follow the guide for the installed major version and keep tokens in the one place that version reads |
| How to check | The installed major version matches the setup; a token's value appears in the built CSS (UI-01) |
| Source | tailwindcss.com/docs/upgrade-guide read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | UI-01 |

## tailwindcss-3 Templates outside the scanned files

| Field | Value |
|---|---|
| What it looks like | Classes used only in one package or folder are missing |
| Why it happens | Version 4 scans the project starting from the current working folder, but skips git-ignored files and installed packages |
| Rule to follow | Register templates in other folders or packages with a `@source` entry |
| How to check | The built CSS contains a class used only in that folder |
| Source | tailwindcss.com/docs/detecting-classes-in-source-files read 2026-12-22 |
| Date | 2026-12-22 |
