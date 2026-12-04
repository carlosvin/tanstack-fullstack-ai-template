# Verification and helpers

## Authors (this template repo)

1. Edit `.agents/skills/{skill-id}/SKILL.md`.
2. Sync the Agent Plugin mirror: `pnpm skills:sync-plugin`.
3. Run `pnpm skills:check` (companions / routing / no agent-run skill installs).
4. Run `pnpm skills:plugin-check` (Agent Plugins mirror + schemas).
5. Run `pnpm skills:waza` (Agent Skills spec; required in CI).

## Runnable helpers

From the repo:

```bash
node .agents/skills/tanstack-promptable-fullstack-app-template/scripts/print-architecture-checklist.mjs
node .agents/skills/tanstack-promptable-fullstack-app-template/scripts/check-companion-presence.mjs
```

With the Agent Plugin installed, the same scripts live under `skills/tanstack-promptable-fullstack-app-template/scripts/`. Optional MCP server `tanstack-architecture` (`plugin/mcp.json` → `./bin/architecture-helper.mjs`) exposes `architecture_checklist`, `companion_presence`, and `list_published_skills`.

## Apps built from the template

Follow **AGENTS.md** §15 — e.g. `pnpm format && pnpm lint && pnpm test && pnpm build`; smoke with the dev server and `/api/health` when configuration allows.
