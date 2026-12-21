# Tool names: Copilot CLI

| Action | Tool | Status |
|---|---|---|
| Ask the developer | Not documented | UNVERIFIED (Q-14). Use the plain-text protocol below |
| Start a subagent | `task` | UNVERIFIED (Q-14). Fallback: a "self" pass |
| Read a file | `view` | Hook reference, read 2026-12-22 |
| Write a file | `create`, `edit`, `str_replace_editor` or `apply_patch` | Hook reference; argument names UNVERIFIED |
| Run a command | `bash` or `powershell` | Hook reference, read 2026-12-22 |
| Call a Warden tool | `<server>-<tool>` | From a user-filed issue, UNSURE. A name that contains `warden` and ends in a Warden tool name |

**Plain-text protocol.** End the reply with one question and numbered options, the recommended one first and a decline option last. Act only on the developer's answer.

Instruction file: Copilot reads `AGENTS.md`. The block and the session-start hook both carry the short form; the later hook text wins.

Subagents: seven agent files ship in the plugin. Start one with `task`; where none can start, review in a separate pass marked "self".
