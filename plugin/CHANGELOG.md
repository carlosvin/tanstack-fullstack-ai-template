# Changelog — tanstack-promptable-fullstack

All notable changes to the Agent Plugin package under `plugin/`.

## 0.3.0

### Added

- Cursor dual manifest at `plugin/.cursor-plugin/plugin.json` for marketplace / local discovery
- Plugin logo at `assets/logo.svg`
- Install smoke: `pnpm skills:plugin-smoke` (local stage + MCP round-trip)
- Author DX: `pnpm skills:prepare` (sync + companion check + plugin check)

### Changed

- MCP `tanstack-architecture` omits `cwd` so clients default to the plugin root (Agent Plugins §7.2.1; avoids Cursor not expanding `${PLUGIN_ROOT}`)
- Docs lead with **whole-plugin** no-clone install (Claude / Codex / Copilot / VS Code / Cursor; OpenCode staging + skills fallback); `npx skills` demoted to skills-only

### Added

- `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json`, and `.github/plugin/marketplace.json` so Claude / Codex / Copilot(+VS Code) can install `plugin/` without cloning
- `scripts/skills/installPlugin.sh` (+ `pnpm skills:plugin-install`) — runs Claude / Codex / Copilot CLIs when present; stages Cursor + OpenCode (`~/.agents/plugins`) local trees

## 0.2.0

### Added

- Optional stdio MCP helper (`bin/architecture-helper.mjs`)
- Architecture checklist + companion presence skill scripts
- Vendored Agent Plugins JSON Schemas in repo validation

## 0.1.0

### Added

- Initial Agent Plugins 1.0.0 package mirroring all six `.agents/skills`
