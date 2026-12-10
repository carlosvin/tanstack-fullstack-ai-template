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
- Plugin logo at `assets/logo.svg`
- Install smoke: `pnpm skills:plugin-smoke` (local stage + MCP round-trip)
- Author DX: `pnpm skills:prepare` (sync + companion check + plugin check)

### Changed

- MCP `tanstack-architecture` omits `cwd` so clients default to the plugin root (Agent Plugins §7.2.1; avoids Cursor not expanding `${PLUGIN_ROOT}`)
- Docs lead with plugin install; `npx skills` remains the supported fallback

## 0.2.0

### Added

- Optional stdio MCP helper (`bin/architecture-helper.mjs`)
- Architecture checklist + companion presence skill scripts
- Vendored Agent Plugins JSON Schemas in repo validation

## 0.1.0

### Added

- Initial Agent Plugins 1.0.0 package mirroring all six `.agents/skills`
