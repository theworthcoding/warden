# Tool names: Codex CLI

| Action | Tool | Status |
|---|---|---|
| Ask the developer | Not documented | UNVERIFIED (Q-14). Use the plain-text protocol below |
| Start a subagent | `spawn_agent`, then `wait_agent` | UNVERIFIED (Q-14). Fallback: a "self" pass |
| Read a file | Not documented | UNVERIFIED (Q-14) |
| Write a file | The patch tool | Name UNVERIFIED (Q-14) |
| Run a command | The shell tool | Name UNVERIFIED (Q-14) |
| Call a Warden tool | MCP tools, name form unverified | A name that contains `warden` and ends in a Warden tool name |

**Plain-text protocol.** End the reply with one question and numbered options, the recommended one first and a decline option last. Act only on the developer's answer.

Instruction file: Codex reads `AGENTS.md`. Plugin hooks must be trusted once, and again after each plugin update; until then the `AGENTS.md` block carries the short form.

Subagents: plugins ship none. Use a generic subagent and give it the brief text from `procedure_get`.
