# Tool names: Claude Code

| Action | Tool | Status |
|---|---|---|
| Ask the developer | AskUserQuestion | Documented |
| Start a subagent | Agent (older name Task) | Documented |
| Read a file | Read; Grep given an explicit path | Documented |
| Write a file | Edit, Write, NotebookEdit | Documented |
| Run a command | Bash | Documented |
| Call a Warden tool | The tool name behind the plugin and server prefix, for example a name that contains `warden` and ends in `doctor` | Prefix form UNVERIFIED (Q-14). Read the exact names from the tool list |
| Search by name | Glob returns names, not contents | Documented |

Instruction file: Claude Code reads `CLAUDE.md`, not `AGENTS.md`. The session-start hook carries the short form, so Warden writes nothing into `CLAUDE.md`.

Subagents: the verifier's lines are recorded by the lead through `evidence_record` word for word, unless the adapter test shows subagents reach Warden's tools.
