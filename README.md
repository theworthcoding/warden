# Warden

**Your production cofounder, for solopreneurs shipping a SaaS.**

Warden guides your coding agent through setting up a new SaaS. It helps you choose services, identifies the accounts you need, and checks the production baseline before feature work. It records evidence for each verified rule and requires a written waiver to proceed past an unmet requirement.

## Install

Use Node.js 20 or later.

### Claude Code

Run these commands inside Claude Code.

```text
/plugin marketplace add theworthcoding/warden
/plugin install warden@warden
```

You can also install Warden in one step.

```text
/plugin install warden --marketplace theworthcoding/warden
```

In an empty project, run `/warden:start` to get started.

### Codex CLI

```sh
codex plugin marketplace add theworthcoding/warden
```

Open `/plugins` in Codex and install Warden from the marketplace you added. Trust Warden’s hooks when prompted. If an update changes the hooks, trust them again.

Founder questions appear as pickers through Warden’s `ask` tool.

### Copilot CLI

```sh
copilot plugin install theworthcoding/warden
```

### Antigravity

```sh
agy plugin install github.com/theworthcoding/warden
```

### Other agents

Run this from your project’s Git repository.

```sh
npx -y @theworthcoding/warden install
```

The installer copies Warden’s skills to `.agents/skills/`, adds a marked Warden block to `AGENTS.md`, and prints the MCP server entry to add to your agent’s configuration.
