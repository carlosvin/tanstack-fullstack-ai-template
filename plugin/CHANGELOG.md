# Changelog — tanstack-promptable-fullstack

All notable changes to the Agent Plugin package under `plugin/`.

## 0.3.4

### Security

- `agentic-ux` adds an early **Untrusted content** section for repository fields returned by view tools (skills.sh Snyk **W011**). Skill `metadata.version` 0.7.7.
- Architecture skill restates **Local sources only** (no mutable remote raw source URLs) so a skills.sh rescan stays clear of **W012**. Skill `metadata.version` 1.39.4.

## 0.3.3

### Security

- Architecture skill no longer points agents at raw `main` source URLs or an unpinned `npx @tanstack/cli` (skills.sh Snyk W012 follow-up). Skill `metadata.version` 1.39.2.
- `skills:check` rejects any `raw.githubusercontent.com` link and any `npx <package>` run instruction in `SKILL.md` bodies. The no-auto-install sentence may still name `npx` to forbid it.

## 0.3.2

### Security

- `observability-and-env` Sentry init is privacy-first: explicit `dataCollection` opts out of automatic PII (clears skills.sh Snyk **E004**); mirrors `instrument.shared.mts`

## 0.3.1

### Security

- Companion sections no longer instruct agents to run `npx skills` or fetch raw `AGENTS.md` as runtime instructions (skills.sh Snyk W012/W013)
- `skills:check` requires the no-auto-install trust boundary and rejects installer commands in `SKILL.md` bodies

## 0.3.0

### Added

- Cursor dual manifest at `plugin/.cursor-plugin/plugin.json` for marketplace / local discovery
- Claude Code MCP manifest at `plugin/.mcp.json` (`${CLAUDE_PLUGIN_ROOT}/bin/architecture-helper.mjs`)
- Plugin logo at `assets/logo.svg`
- Install smoke: `pnpm skills:plugin-smoke` (local stage + MCP round-trip)
- Author DX: `pnpm skills:prepare` (sync + companion check + plugin check)
- `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json` (`./plugin` local source), and `.github/plugin/marketplace.json` so Claude / Codex / Copilot(+VS Code) can install `plugin/` without cloning
- `scripts/skills/installPlugin.sh` (+ `pnpm skills:plugin-install`) — runs Claude / Codex / Copilot CLIs when present; safely stages Cursor + OpenCode (`~/.agents/plugins`) local trees when detected or requested

### Changed

- MCP `tanstack-architecture` omits `cwd` in `mcp.json` so Agent Plugins clients default to the plugin root (Agent Plugins §7.2.1; avoids Cursor not expanding `${PLUGIN_ROOT}`)
- Docs lead with **whole-plugin** no-clone install (Claude / Codex / Copilot / VS Code / Cursor; OpenCode staging + skills fallback); `npx skills` demoted to skills-only fallback

## 0.2.0

### Added

- Optional stdio MCP helper (`bin/architecture-helper.mjs`)
- Architecture checklist + companion presence skill scripts
- Vendored Agent Plugins JSON Schemas in repo validation

## 0.1.0

### Added

- Initial Agent Plugins 1.0.0 package mirroring all six `.agents/skills`
