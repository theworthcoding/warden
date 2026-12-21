# Domain: ui

## Pick
Pick: Tailwind CSS with shadcn/ui, and axe-core for accessibility checks, when the front end is React. Reason: a token-based design system with accessible defaults, and the code lives in the repository. Fallback: Tailwind CSS with daisyUI for server-rendered templates or Svelte. Exit: owned components, or plain CSS classes.

## Order of work
Tokens before any screen (UI-01), forms and states while building (UI-03, UI-04), then the axe run, widths, focus and themes at surface (UI-02, UI-05, UI-06, UI-08).

## Rules
- UI-01: colours, spacing, radius and type sizes come from one token source. Mistake: a hex value inside a component.
- UI-02: axe finds zero serious or critical issues on home, sign-up, sign-in and the main signed-in page. Mistake: testing only the home page.
- UI-03: every field has a visible label and a linked error, and each form works by keyboard. Mistake: a placeholder used as the label.
- UI-04: each list and form renders empty, loading and error states. Mistake: only the happy path.
- UI-05: no sideways scroll from 360 to 1440 pixels. Mistake: testing one width.
- UI-06: focus is visible and motion respects the reduced-motion setting. Mistake: removing the outline.
- UI-07: one gallery page shows every component in every state. Mistake: a gallery that misses error states.
- UI-08: a dark theme comes from the same tokens and passes contrast. Mistake: a second set of colours.

## Ask the developer
- Is there a brand colour or font to start from?
- Is the front end React, server-rendered templates or Svelte?

## Red flags
| Thought | Reality |
|---|---|
| "One inline colour will not hurt" | UI-01 searches for literals |
| "Automated checks cover accessibility" | Keep a keyboard test beside the axe run |
| "Skip the empty state, there is no data yet" | New users see it first |
