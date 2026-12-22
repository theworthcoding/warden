# Tool names: Codex CLI

| Action | Tool | Status |
|---|---|---|
| Ask the developer | Warden `ask` tool (MCP form) | Use the plain-text protocol only when `ask` says the agent cannot show a picker |
| Start a subagent | `spawn_agent`, then `wait_agent` | UNVERIFIED (Q-14). Fallback: a "self" pass |
| Read a file | None documented; reads go through the shell | The hook sees a read as a shell command |
| Write a file | `apply_patch` (Edit and Write also recognised) | Hook reference, read 2026-12-22 |
| Run a command | `Bash`, `exec_command` or `shell` | Hook reference, read 2026-12-22 |
| Call a Warden tool | `mcp__<server>__<tool>` | A name that contains `warden` and ends in a Warden tool name |

**Plain-text protocol.** End the reply with one question and numbered options, with the recommended option first. Give the developer a way to type their own answer or decline. Act only on the developer's answer.

Pass `project_dir` with the absolute session working directory on every Warden tool call. The plugin hooks supply this path.

Instruction file: Codex reads `AGENTS.md`. Plugin hooks must be trusted once, and again after each plugin update; until then the `AGENTS.md` block carries the short form.

Subagents: plugins ship none. Use a generic subagent and give it the brief text from `procedure_get`.
