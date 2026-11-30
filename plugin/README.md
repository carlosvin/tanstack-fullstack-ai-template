# tanstack-promptable-fullstack (Agent Plugin)

Portable [Agent Plugins](https://agent-plugins.org/) package that ships **all** template [Agent Skills](https://agentskills.io) in one marketplace/local install — same contracts as `.agents/skills/`.

Skill bodies are authored under `.agents/skills/` (source of truth). `plugin/skills/` is a synced mirror required by the Agent Plugins layout so existing `npx skills` installs, raw GitHub URLs, and in-repo agents keep working.

## Install (no clone — any harness)

External users install the full companion set without checking out this repo:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
```

Choose harnesses (Cursor, Claude Code, Codex, Windsurf, …):

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template -a cursor -a claude-code -a codex
npx skills add carlosvin/tanstack-fullstack-ai-template -g   # user-global
```

`--all` installs every skill to every supported agent without confirmation (may create dirs for unused harnesses). Selective `--skill <id>` still works for debugging.

**Optional helper** (runs `npx skills` for you, and also stages the Cursor local Agent Plugin + MCP when `~/.cursor` exists):

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- -a claude-code
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- --skills-only -a codex
```

From a checkout: `pnpm skills:plugin-install` or `./scripts/skills/installPlugin.sh`. Cursor local path: `~/.cursor/plugins/local/tanstack-promptable-fullstack` → **Developer: Reload Window**.

## Skills included

| Skill | Use when |
|-------|----------|
| `tanstack-promptable-fullstack-app-template` | Entities, schemas, routes, AI tools, auth, server boundaries |
| `observability-and-env` | Env parse, logging, Sentry, `shellSession` |
| `reference-tech-stack` | Which packages this template uses |
| `repository-architecture` | Collection repos, indexes, lifetime |
| `promptable-ux` | Side or prompt-first chrome, mobile first, assistant markdown |
| `agentic-ux` | Fully agentic tool-only shell |

With the full set installed you do **not** need per-skill companion installs.

## Other Cursor / Agent Plugins install paths

### Team / repo marketplace

1. Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo → `https://github.com/carlosvin/tanstack-fullstack-ai-template`.
2. Customize → find **tanstack-promptable-fullstack** → Install (project or user scope).
3. Confirm six skills appear from this plugin (optional MCP: `tanstack-architecture`).

### Local development / smoke

Prefer `pnpm skills:plugin-install` (or the curl one-liner above). Manual equivalent:

```bash
mkdir -p ~/.cursor/plugins/local
rm -rf ~/.cursor/plugins/local/tanstack-promptable-fullstack
cp -R plugin ~/.cursor/plugins/local/tanstack-promptable-fullstack
```

Then **Developer: Reload Window** and open Customize. Packaging smoke (no UI required):

```bash
pnpm skills:plugin-smoke
```

That stages a temp local tree, checks dual manifests + marketplace version alignment, and round-trips the MCP helper with `cwd` = plugin root.

### Public marketplace

Optional listing: submit the repo at [cursor.com/marketplace/publish](https://cursor.com/marketplace/publish) after local smoke. Checklist: root `plugin/plugin.json` (Agent Plugins) + `plugin/.cursor-plugin/plugin.json` (Cursor dual), six skills, README, logo `plugin/assets/logo.svg`, marketplace entry `.cursor-plugin/marketplace.json`.

### Other Agent Plugins clients

Point the client at this `plugin/` directory (Agent Plugins 1.0.0). Skills are immediate children of `skills/` with `SKILL.md`.

## Using this repo as the app

No install step: agents that scan `.agents/skills/` still see the same skill trees.

## After install

1. Route by each skill’s `USE FOR` / `DO NOT USE FOR` and **Skill routing** tables.
2. Architecture work: Core Contract + Architecture Checklist in the parent skill.
3. When UX is unclear: **Choose a UX** — ask and wait (`side` / `prompt-first` / `agentic`).

## Helpers (scripts + MCP)

Print the Architecture Checklist (kept in sync with the skill body):

```bash
node skills/tanstack-promptable-fullstack-app-template/scripts/print-architecture-checklist.mjs
node skills/tanstack-promptable-fullstack-app-template/scripts/check-companion-presence.mjs
```

Optional MCP server (declared in `mcp.json`): `tanstack-architecture` via `./bin/architecture-helper.mjs` with tools `list_published_skills`, `architecture_checklist`, and `companion_presence`.

`cwd` is omitted on purpose — Agent Plugins clients must default the subprocess working directory to the plugin root. Cursor does not expand `${PLUGIN_ROOT}`; a relative `./bin/…` command with default cwd stays portable. Clients that do not load MCP still get all skills.

## Authors

Edit `.agents/skills/<id>/SKILL.md`, then:

```bash
pnpm skills:prepare   # sync + skills:check + skills:plugin-check
pnpm skills:plugin-smoke
```

Version the plugin in `plugin/plugin.json`, `plugin/.cursor-plugin/plugin.json`, and `.cursor-plugin/marketplace.json` together (CI fails on drift). See `plugin/CHANGELOG.md`.

Full distribution plan: [docs/agent-plugins-distribution-plan.md](../docs/agent-plugins-distribution-plan.md).
