# tanstack-promptable-fullstack (Agent Plugin)

Portable [Agent Plugins](https://agent-plugins.org/) package that ships **all** template [Agent Skills](https://agentskills.io) in one install.

Skill bodies are the same contracts authored under `.agents/skills/` in this repo. That path stays the **source of truth** so existing `npx skills` installs, raw GitHub URLs, and in-repo agents keep working. `plugin/skills/` is a synced mirror required by the Agent Plugins layout.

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

## Install (Cursor)

1. **Team marketplace:** Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo → `https://github.com/carlosvin/tanstack-fullstack-ai-template`.
2. **Customize** → find **tanstack-promptable-fullstack** → **Install** (project or user scope).
3. Confirm six skills appear from this plugin.

**Local test:** copy or clone this `plugin/` directory into your client’s local plugins folder so `plugin.json` is at that package root.

## Install (other Agent Plugins clients)

Point the client at this `plugin/` directory (Agent Plugins 1.0.0). Skills are immediate children of `skills/` with `SKILL.md`.

## Fallback (unchanged Agent Skills CLI)

Existing installs keep working:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
npx skills add carlosvin/tanstack-fullstack-ai-template --skill <id>
gh skill install carlosvin/tanstack-fullstack-ai-template
```

Prefer installing **all** skills when not using the plugin. Selective `--skill` still works for debugging.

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

Optional MCP server (declared in `mcp.json`): `tanstack-architecture` via `./bin/architecture-helper.mjs` with tools `list_published_skills`, `architecture_checklist`, and `companion_presence`. Clients that do not load MCP still get all skills.

## Authors

Edit `.agents/skills/<id>/SKILL.md`, then sync the plugin mirror:

```bash
pnpm skills:sync-plugin
pnpm skills:check
pnpm skills:plugin-check
```

Full distribution plan: [docs/agent-plugins-distribution-plan.md](../docs/agent-plugins-distribution-plan.md).
