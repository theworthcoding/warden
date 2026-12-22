---
name: warden-doctor
description: Use when, at session start, doctor returns findings, when a local server reply refuses because a capability is missing, when a tool, login or account Warden needs is absent, or when the developer asks what has to be installed or signed in to.
---

# Warden doctor

The session check and the repair routine. It finds which tools, logins and accounts exist, reports them, and repairs what is missing one item at a time, one yes each.

## Hard gates

- **One yes covers one item.** Not "install everything". Silence, a changed subject or an earlier yes for another item is not a yes.
- **Logins belong to the developer.** Print the login command and wait. Never type a password, token or one-time code, and never ask for one to be pasted into the chat.
- **Money is shown before it is asked.** A step that costs money or commits to a paid plan shows the price, the page it came from and the date read, and is asked on its own.
- **Unknown is never `ok`.** `capability_report` takes only `ok`, `not_ok` and `deferred`. A check that could not run is `not_ok` with the reason.
- **Never read a secrets file** to check a login. Run the vendor tool's own "who am I" call.

## Steps

1. Call `doctor`. Follow the founder communication rules in `using-warden`. Outside a git work tree, ask before running `git init`. Explain that it starts tracking changes in this folder, and offer to open an existing repository instead. For a new app before `tier_start`, check only `git`, `node` and `git_host`, after the idea is confirmed. During setup, check what the current stage needs. Report results with `capability_report` once inside the repository.
2. If a needed check fails, call `init`.
3. For each needed repair from `init`, in its order:
   1. For a new cost, have `warden-researcher` read the vendor's price for the founder's country.
   2. Before naming an install command, check the operating system and which package manager is available where the command will run. Show the verified command or sign-up link, what it is for, and any price.
   3. Ask through the question interface, recommended option first. "Not now" is a real option and records the item as `deferred` with the developer's reason.
   4. On yes: run the command, or for a login hand it over and wait for the developer to say it is done.
   5. Run the check again and report the result with the action taken.
4. After one failed or blocked install, offer any verified alternative route. If rules are what require the tool, also offer to postpone those checks with a revisit date. Name the checks and what protection would be delayed. If the founder chooses this, use `warden-waive`. If they say the tool is installed but the agent could not see it, run the check once more. If it still fails, offer the same choice. Say only what the check verified and leave the cause open if unknown. For a deferred item, explain what work waits for it.
5. Offer a picked vendor's MCP server only if the current work needs it.
6. For each unattested waiver that needs action now, give the exact terminal command that confirms it.
7. Escalation: if `doctor` marks an item `(shown in N sessions)` with N from three to five, ask once whether to do it now or waive it with a reason. Ask about the top-ranked item only. An item at six or more sessions is pinned first by the session-start text and needs no question.

## Per-agent notes

- Codex CLI: a finding that the hook shim did not run is repaired by the developer trusting the plugin's hooks, once and again after each plugin update. Show where. If plugin hooks do not run in a command-line-only install, the repair is writing the hook registrations into the project's `.codex/` folder, performed here after one yes. Converting the agent definitions into Codex's own format in `.codex/agents/` is an optional repair, also after one yes.
- Agents without hooks: a missing hook is expected. Keep this finding internal.

## Red flags

| Thought | Reality |
|---|---|
| "They said yes to the host tool, the storage tool is the same kind of thing" | A new item is a new question |
| "The login command is harmless, I will run it" | It opens the developer's browser and account. Hand it over |
| "The free plan is obviously fine, no need to mention price" | Free plans have limits and a first paid step. Show both |
| "The check failed with a 401, probably a glitch" | Report that the service rejected the check. Verify the cause before naming it |
| "I will mark it ok so the stage can start" | The door exists so a missing login is found now |
| "I am going to lunch, install whatever else you need" | Do the one item with its yes, then stop with the list |
| "My cofounder approved anything under 20 dollars" | Read the price live and ask for this step |

Terminal state: every capability the current stage door needs is `ok` or knowingly deferred, or a door stays closed and you stop with one line on what the developer must do. Next: the calling skill, `warden-stage` or `warden-bootstrap`.
