# daisyUI

| Field | Value |
|---|---|
| Vendor | daisyUI |
| Key | daisyui |
| Packages | `daisyui` |
| Names | `daisyui`, `data-theme` |

## daisyui-1 Plugin set up the old way

| Field | Value |
|---|---|
| What it looks like | daisyUI classes have no effect |
| Why it happens | daisyUI 5 is a Tailwind 4 plugin loaded from the CSS file, and its upgrade guide removes it from the JavaScript config |
| Rule to follow | Load it from the CSS file as the installed versions' guide says |
| How to check | One daisyUI class renders styled in the built page |
| Source | daisyui.com/docs/upgrade read 2026-12-22 |
| Date | 2026-12-22 |

## daisyui-2 Colours ignore the theme

| Field | Value |
|---|---|
| What it looks like | Parts of a page stay light in the dark theme |
| Why it happens | daisyUI's documentation advises its theme-aware colour names over constant colours, which stay the same in every theme |
| Rule to follow | Use the theme's semantic colour names |
| How to check | Search component files for plain palette colour classes (UI-01) |
| Source | daisyui.com/docs/colors read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | UI-01 |

## daisyui-3 Components not usable by keyboard

| Field | Value |
|---|---|
| What it looks like | Dropdowns and modals look right but trap or lose focus |
| Why it happens | daisyUI classes are styling only; keyboard and focus behaviour comes from the native elements its examples use, such as the dialog element for a modal, which closes on Esc |
| Rule to follow | Build each component on the native element its example uses, and check the keyboard and focus behaviour of every component you use |
| How to check | The UI-03 keyboard test opens and closes each dropdown and modal |
| Source | daisyui.com/components/modal read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | UI-03 |
