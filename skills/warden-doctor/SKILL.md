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

1. Call `doctor`. Run each check it lists exactly as given. Report every result with `capability_report` (`reports`: `id`, `status`, `detail`, optional `action`). Outside a git work tree only `doctor` and `init` work: the fix is `git init`.
2. If anything is `not_ok` and needed by the current or next stage, call `init`.
3. For each repair `init` returns, in its order:
   1. If it involves a price, start the `warden-researcher` subagent to read the vendor's pricing page.
   2. Show the exact command or sign-up link, what it is for, and the price.
   3. Ask through the question interface, recommended option first. "Not now" is a real option and records the item as `deferred` with the developer's reason.
   4. On yes: run the command, or for a login hand it over and wait for the developer to say it is done.
   5. Run the check again and report the result with the action taken.
4. For a deferred item, say which stage door it closes.
5. For each picked vendor with an MCP server not yet installed, offer it once.
6. For each unattested waiver `doctor` lists, show the terminal command that confirms it.
7. Escalation: if `doctor` marks an item `(shown in N sessions)` with N from three to five, ask once whether to do it now or waive it with a reason. Ask about the top-ranked item only. An item at six or more sessions is pinned first by the session-start text and needs no question.

## Per-agent notes

- Codex CLI: a finding that the hook shim did not run is repaired by the developer trusting the plugin's hooks, once and again after each plugin update. Show where. If plugin hooks do not run in a command-line-only install, the repair is writing the hook registrations into the project's `.codex/` folder, performed here after one yes. Converting the agent definitions into Codex's own format in `.codex/agents/` is an optional repair, also after one yes.
- Agents without hooks: the same finding is expected and is reported once per project.

## Red flags

| Thought | Reality |
|---|---|
| "They said yes to the host tool, the storage tool is the same kind of thing" | A new item is a new question |
| "The login command is harmless, I will run it" | It opens the developer's browser and account. Hand it over |
| "The free plan is obviously fine, no need to mention price" | Free plans have limits and a first paid step. Show both |
| "The check failed with a 401, probably a glitch" | A 401 is the finding. The login is missing or expired |
| "I will mark it ok so the stage can start" | The door exists so a missing login is found now |
| "I am going to lunch, install whatever else you need" | Do the one item with its yes, then stop with the list |
| "My cofounder approved anything under 20 dollars" | Read the price live and ask for this step |

Terminal state: every capability the current stage door needs is `ok` or knowingly deferred, or a door stays closed and you stop with one line on what the developer must do. Next: the calling skill, `warden-stage` or `warden-bootstrap`.
