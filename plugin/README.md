# tanstack-promptable-fullstack (Agent Plugin)

Portable [Agent Plugins](https://agent-plugins.org/) package: **all six** template [Agent Skills](https://agentskills.io) **plus** the optional architecture MCP helper.

Skill bodies are authored under `.agents/skills/` (source of truth). `plugin/skills/` is a synced mirror required by the Agent Plugins layout.

## Install the whole plugin (no clone)

Pick your harness. These install the **plugin package** (skills + MCP), not skills alone.

### Claude Code

```bash
claude plugin install tanstack-promptable-fullstack --marketplace carlosvin/tanstack-fullstack-ai-template
```

In a session: `/plugin install tanstack-promptable-fullstack --marketplace carlosvin/tanstack-fullstack-ai-template`

### Codex

```bash
codex plugin marketplace add carlosvin/tanstack-fullstack-ai-template
codex plugin add tanstack-promptable-fullstack@tanstack-fullstack-marketplace
```

### GitHub Copilot CLI

```bash
copilot plugin marketplace add carlosvin/tanstack-fullstack-ai-template
copilot plugin install tanstack-promptable-fullstack@tanstack-fullstack-marketplace
```

Catalog lives at `.github/plugin/marketplace.json` (Copilot CLI also checks `.claude-plugin/` and `.plugin/`).

### VS Code (Copilot Chat)

1. Run `Chat: Open Customizations` (or open **Customizations** from Chat) → **Browse** / **Plugins** → **Configure Marketplaces**.
2. Add `carlosvin/tanstack-fullstack-ai-template` (or `https://github.com/carlosvin/tanstack-fullstack-ai-template.git`; or set `"chat.plugins.marketplaces": ["carlosvin/tanstack-fullstack-ai-template"]` in VS Code settings).
3. Install **tanstack-promptable-fullstack**.

Same Agent Plugins 1.0 package Copilot CLI uses.

### Cursor

**Marketplace (recommended):** Customize → Plugins → add marketplace  
`https://github.com/carlosvin/tanstack-fullstack-ai-template` → install **tanstack-promptable-fullstack**.

**One-liner (local plugins folder, no clone):**

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- --cursor-only
```

### OpenCode

Stock OpenCode does **not** ship an Agent Plugins marketplace. Two paths:

**A — Stage the whole plugin** (skills + MCP files under `~/.agents/plugins/`), then load with a community Agent Plugins client such as [`@hamzaibili/opencode-agent-plugins`](https://www.npmjs.com/package/@hamzaibili/opencode-agent-plugins):

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- --opencode-only
```

**B — Skills only** (no MCP package):

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template -a opencode -y
```

### Any / detect harness CLIs

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
```

Runs Claude / Codex / Copilot plugin CLIs when present, and stages Cursor / OpenCode local plugin folders when detected. From a checkout: `pnpm skills:plugin-install` (or `pnpm skills:plugin-install -- --cursor-only`).

## Skills included

| Skill | Use when |
|-------|----------|
| `tanstack-promptable-fullstack-app-template` | Entities, schemas, routes, AI tools, auth, server boundaries |
| `observability-and-env` | Env parse, logging, Sentry, `shellSession` |
| `reference-tech-stack` | Which packages this template uses |
| `repository-architecture` | Collection repos, indexes, lifetime |
| `promptable-ux` | Side or prompt-first chrome, mobile first, assistant markdown |
| `agentic-ux` | Fully agentic tool-only shell |

With the plugin installed you do **not** need per-skill companion installs.

## Marketplace files in this repo

| Harness | Marketplace manifest |
|---------|----------------------|
| Cursor | `.cursor-plugin/marketplace.json` (`source`: `plugin`) |
| Claude Code | `.claude-plugin/marketplace.json` (`source`: `./plugin`) |
| Codex | `.agents/plugins/marketplace.json` (+ also reads Cursor/Claude manifests) |
| Copilot CLI / VS Code | `.github/plugin/marketplace.json` (GitHub-documented path; CLI also reads `.claude-plugin/`) |

## Other Cursor paths

### Team marketplace

1. Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo → `https://github.com/carlosvin/tanstack-fullstack-ai-template`.
2. Customize → find **tanstack-promptable-fullstack** → Install.
3. Confirm six skills + optional MCP `tanstack-architecture`.

### Local / smoke

```bash
pnpm skills:plugin-install -- --cursor-only   # or ./scripts/skills/installPlugin.sh --cursor-only
pnpm skills:plugin-smoke                      # packaging + MCP round-trip (no UI)
```

### Public marketplace

Optional: [cursor.com/marketplace/publish](https://cursor.com/marketplace/publish). Checklist: `plugin/plugin.json`, `plugin/.cursor-plugin/plugin.json`, six skills, logo, marketplace entry.

## Using this repo as the app

No install step: agents that scan `.agents/skills/` still see the skill trees. The plugin package is for **other** projects / harnesses.

## After install

1. Route by each skill’s `USE FOR` / `DO NOT USE FOR` and **Skill routing** tables.
2. Architecture work: Core Contract + Architecture Checklist in the parent skill.
3. When UX is unclear: **Choose a UX** — ask and wait (`side` / `prompt-first` / `agentic`).

## Helpers (scripts + MCP)

```bash
node skills/tanstack-promptable-fullstack-app-template/scripts/print-architecture-checklist.mjs
node skills/tanstack-promptable-fullstack-app-template/scripts/check-companion-presence.mjs
```

MCP server `tanstack-architecture` (`mcp.json` for Agent Plugins 1.0 + `.mcp.json` for Claude Code → `bin/architecture-helper.mjs`): `list_published_skills`, `architecture_checklist`, `companion_presence`. `cwd` is omitted in `mcp.json` so Agent Plugins clients default to the plugin root.

## Skills-only fallback

If a harness has no plugin marketplace yet (or you only want skill folders):

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
```

That installs skill folders only (no MCP package). Prefer the plugin commands above when available.

## Authors

Edit `.agents/skills/<id>/SKILL.md`, then:

```bash
pnpm skills:prepare
pnpm skills:plugin-smoke
```

Keep versions aligned in `plugin/plugin.json`, `plugin/.cursor-plugin/plugin.json`, and every marketplace `marketplace.json` under `.cursor-plugin/`, `.claude-plugin/`, `.agents/plugins/`, and `.github/plugin/` (`pnpm skills:plugin-check`). See `plugin/CHANGELOG.md`.

Plan: [docs/agent-plugins-distribution-plan.md](../docs/agent-plugins-distribution-plan.md).
