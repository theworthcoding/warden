# Tool names: Antigravity CLI

Gemini CLI's tool names do not apply here: Antigravity is a different agent.

| Action | Tool | Status |
|---|---|---|
| Ask the developer | Warden `ask` tool (MCP form) | The picker appears if the agent supports MCP forms. Use the plain-text protocol only when `ask` says the agent cannot show a picker |
| Start a subagent | Not documented | UNVERIFIED (Q-14). Fallback: a "self" pass |
| Read a file | `read_file` | Hook reference, read 2026-12-22 |
| Write a file | `write_file` or `edit_file` | Hook reference, read 2026-12-22 |
| Run a command | `run_command` | Hook reference, read 2026-12-22 |
| Call a Warden tool | `call_mcp_tool` with the server name, or `mcp_<server>_<tool>` | A name that contains `warden` and ends in a Warden tool name |

**Plain-text protocol.** End the reply with one question and numbered options, with the recommended option first. Give the developer a way to type their own answer or decline. Act only on the developer's answer.

Instruction file: Antigravity reads `AGENTS.md` and `GEMINI.md` and ignores `CLAUDE.md`. Warden writes only into `AGENTS.md`.

Subagents: markdown agent files ship in the plugin's `agents/` folder. How the lead starts one is unverified; fall back to a "self" pass.
