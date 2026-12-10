# Plan: Agent Plugins distribution for template skills

**Status:** Phase A + B + C done  
**Spec:** [Agent Plugins 1.0.0](https://agent-plugins.org/specification)  
**Skill format (unchanged):** [Agent Skills](https://agentskills.io) `SKILL.md`  
**Goal:** Ship all six companion skills as **one** portable plugin, document install/use, and add optional abilities (scripts + MCP) without inventing a second skill format — **without breaking existing skill installs**.

---

## 0. Backward compatibility (hard requirement)

Existing consumers must keep working after packaging. Treat these as release blockers:

| Path | Must keep working |
|------|-------------------|
| `.agents/skills/<id>/SKILL.md` | Real directory tree in git (not a symlink). In-repo agents, Cloud agents, AGENTS.md links, Waza, skill evals. |
| `npx skills add carlosvin/tanstack-fullstack-ai-template` | Discovers skills from `.agents/skills/` in this repo. |
| `npx skills add … --skill <id>` | Selective install still resolves the same `SKILL.md` files. |
| `gh skill install …` | Same source tree. |
| Raw GitHub URLs | `https://raw.githubusercontent.com/…/main/.agents/skills/<id>/SKILL.md` (used by `scripts/skills/install.sh`). |
| Human fallback install docs (`plugin/README.md`, `skills/README.md`) | Keep `npx skills add …` for operators. **Do not** put installer commands in `SKILL.md` (Snyk W012/W013); `skills:check` rejects them. |
| Already-installed global skills | Copies already on disk under `~/.cursor/skills` (etc.) are unaffected by this repo change. |

**Why not make `plugin/skills` the only physical tree?** Agent Plugins forbids package paths that resolve outside the plugin root, so `plugin/skills` cannot symlink to `.agents/skills`. If we *moved* files to `plugin/skills` and symlinked `.agents/skills` → plugin, **raw.githubusercontent.com and many CLI listers would break** (git stores the symlink blob; children are not at `.agents/skills/...` in the tree).

**Compat layout:**

- **Source of truth (old path):** `.agents/skills/` — authors edit here.
- **Plugin mirror:** `plugin/skills/` — exact copy for Agent Plugins clients; kept in sync by `pnpm skills:sync-plugin` and enforced by `pnpm skills:plugin-check`.

---

## 1. Why add a plugin

Today skills install mainly via:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
npx skills add carlosvin/tanstack-fullstack-ai-template --skill <id>
```

That stays supported. The plugin adds:

| Pain | Plugin effect |
|------|----------------|
| Selective `--skill` misses companions | One plugin install → all six skills |
| No marketplace unit | Cursor / Agent Plugins clients can install one package |
| Prose-only abilities | Phase B can add `scripts/` + optional coding-agent MCP inside the plugin |

---

## 2. Design principles

1. **One skill format** — agentskills.io `SKILL.md` only.
2. **One plugin** — all six skills; do not merge into one mega-skill.
3. **Portable first** — root `plugin/plugin.json` (Agent Plugins 1.0.0).
4. **Old path stays authoritative** — `.agents/skills` remains a real directory; `plugin/skills` is a mirrored, self-contained copy.
5. **Whole-plugin install is primary** — Claude / Codex / Copilot / VS Code / Cursor marketplace (or `installPlugin.sh`); OpenCode stages `~/.agents/plugins` + community client (or skills-only); `npx skills` is skills-only fallback.

---

## 3. Target layout

```text
.agents/skills/                              # SOURCE OF TRUTH (do not delete / do not symlink away)
├── tanstack-promptable-fullstack-app-template/
│   ├── SKILL.md
│   └── references/
├── observability-and-env/
├── reference-tech-stack/
├── repository-architecture/
├── promptable-ux/
└── agentic-ux/

plugin/                                      # Agent Plugin root (distributable unit)
├── plugin.json                              # Agent Plugins 1.0.0
├── .cursor-plugin/plugin.json               # Cursor dual manifest
├── assets/logo.svg
├── README.md
├── CHANGELOG.md
├── LICENSE
├── mcp.json                                 # Agent Plugins 1.0 MCP config
├── .mcp.json                                # Claude Code MCP config (${CLAUDE_PLUGIN_ROOT})
├── bin/architecture-helper.mjs
└── skills/                                  # Mirrored trees (no outbound symlinks)
    └── <same six skill ids>/

.cursor-plugin/marketplace.json              # source: "plugin"
.claude-plugin/marketplace.json              # source: "./plugin"
.agents/plugins/marketplace.json             # Codex: { source: "local", path: "./plugin" }
.github/plugin/marketplace.json              # Copilot / VS Code: "./plugin"

scripts/skills/
├── syncPluginSkills.mjs                     # .agents/skills → plugin/skills
├── validatePlugin.mjs                       # schema + mirror + real .agents/skills + marketplaces
├── installPlugin.sh                         # multi-harness no-clone install/staging helper
├── installPlugin.test.ts                    # shell installer tests
└── smokePluginInstall.mjs                   # local install stage + MCP smoke
```

### Manifest

See `plugin/plugin.json`. Name: `tanstack-promptable-fullstack`. Keep `plugin/plugin.json`, `plugin/.cursor-plugin/plugin.json`, and all four `marketplace.json` files (`.cursor-plugin/`, `.claude-plugin/`, `.agents/plugins/`, `.github/plugin/`) aligned (`pnpm skills:plugin-check`).

---

## 4. Phased implementation

### Phase A — Package + docs (compat-first) — **done**

| Step | Work | Status |
|------|------|--------|
| A1 | `plugin/plugin.json`, `LICENSE`, `README.md` | Done |
| A2 | Mirror skills into `plugin/skills` (do **not** remove `.agents/skills`) | Done |
| A3 | `pnpm skills:sync-plugin` + `pnpm skills:plugin-check` (fail if `.agents/skills` is a symlink or mirror drifts) | Done |
| A4 | Marketplace entry `.cursor-plugin/marketplace.json` | Done |
| A5 | Fix `install.sh` to include `agentic-ux`; keep `.agents/skills` raw URLs | Done |
| A6 | Docs: plugin README + plan + skills README pointers | Done |
| A7 | CI runs `skills:plugin-check` | Done |
| A8 | Keep companion `npx skills` commands unchanged (compat) | Superseded — install commands moved out of `SKILL.md` (Snyk W012/W013); human docs retain fallback |

**Follow-up (security):** Companion sections no longer instruct agents to run `npx skills`. `skills:check` requires the no-auto-install trust boundary and rejects `npx` run instructions and `raw.githubusercontent.com` links in skill bodies.

### Phase B — Ability upgrades — **done**

| Step | Work | Status |
|------|------|--------|
| B1 | Architecture skill `scripts/print-architecture-checklist.mjs` + `check-companion-presence.mjs` | Done |
| B2 | Optional `plugin/mcp.json` + `plugin/bin/architecture-helper.mjs` (stdio MCP tools) | Done |
| B3 | Vendored Agent Plugins JSON Schemas + AJV in `skills:plugin-check` | Done |
| B4 | More `references/` extraction (`verification.md`) to stay under Waza 10k | Done |

**Do not** bundle app `/api/mcp`. Skill scripts sync into the plugin mirror like any other skill files.

### Phase C — Distribution — **done**

| Step | Work | Status |
|------|------|--------|
| C1 | Local install smoke (`pnpm skills:plugin-smoke`) + unit test | Done |
| C2 | Cursor dual manifest + logo + marketplace version alignment | Done |
| C3 | Consumer docs lead with whole-plugin no-clone install; `npx skills` as skills-only fallback | Done |
| C4 | MCP omit `cwd` (plugin-root default; Cursor `${PLUGIN_ROOT}` gap) | Done |
| C5 | Author DX `pnpm skills:prepare`; `plugin/CHANGELOG.md` | Done |
| C6 | Public marketplace submit | Manual — [cursor.com/marketplace/publish](https://cursor.com/marketplace/publish) after merge (docs checklist in `plugin/README.md`) |

---

## 5. How to use the plugin

Consumer docs live in [`plugin/README.md`](../plugin/README.md) and the root README. Summary:

- **No clone, whole plugin (primary):** Claude / Codex / Copilot CLI marketplace commands; VS Code Copilot Chat Customize → Plugins; Cursor marketplace or `installPlugin.sh --cursor-only`; OpenCode `installPlugin.sh --opencode-only` (+ community Agent Plugins client) or skills-only.
- **Marketplaces in-repo:** `.cursor-plugin/marketplace.json`, `.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json`, `.github/plugin/marketplace.json` (versions aligned via `skills:plugin-check`).
- **Skills-only fallback:** `npx skills add carlosvin/tanstack-fullstack-ai-template`.
- **This repo:** no install — use `.agents/skills/` as today.

---

## 6. Tooling & CI

| Command | Role |
|---------|------|
| `pnpm skills:check` | Companion reciprocity; rejects `npx` run instructions and `raw.githubusercontent.com` links in skill bodies |
| `pnpm skills:sync-plugin` | Copy `.agents/skills` → `plugin/skills` |
| `pnpm skills:plugin-check` | Agent Plugins manifest + mirror integrity + version alignment |
| `pnpm skills:prepare` | sync + check + plugin-check |
| `pnpm skills:plugin-smoke` | Local Cursor-style stage + MCP round-trip |
| `pnpm skills:waza` | Unchanged; still reads `.agents/skills` |
| `pnpm test:skills` | Includes `validatePlugin` + `smokePluginInstall` tests |

Author workflow after editing a skill:

```bash
# edit .agents/skills/<id>/SKILL.md
pnpm skills:prepare
pnpm skills:plugin-smoke
```

---

## 7. Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Mirror drift | `skills:plugin-check` in lint + Skills workflow |
| Someone “simplifies” by symlinking `.agents/skills` → plugin | `assertAgentsSkillsIsRealDirectory` fails CI |
| Someone symlinks `plugin/skills` → `.agents` | Plugin containment + validatePlugin rejects skill-tree symlinks |
| Dual docs drift | Plugin README is consumer install; skills/README links here |
| Cursor `${PLUGIN_ROOT}` gap | Omit MCP `cwd`; relative `./bin` command; documented in plugin README |

---

## 8. Success criteria

- [x] `plugin/plugin.json` targets Agent Plugins 1.0.0 schema
- [x] All six skills under both `.agents/skills` and `plugin/skills` with identical content
- [x] `.agents/skills` remains a real directory
- [x] `pnpm skills:check` / `pnpm skills:plugin-check` / plugin unit tests pass
- [x] `pnpm test:skill-evals` green locally; `pnpm skills:waza` when Waza CLI available / CI
- [x] Consumer docs lead with whole-plugin no-clone install; `npx skills` documented as skills-only fallback
- [x] (Phase B) Runnable helpers + optional MCP beyond prose
- [x] (Phase C) Verified plugin packaging (`pnpm skills:plugin-smoke` + documented Cursor local/marketplace steps)
- [ ] (Optional ops) Public Cursor marketplace listing after human submit

---

## 9. PR sequence

1. **This PR** — Phase A + B + C (packaging, abilities, install smoke, plugin-first docs).
2. Optional follow-up — public marketplace listing once maintainers submit at cursor.com/marketplace/publish.

---

## 10. Non-goals

- Replacing Agent Skills with another schema
- Merging six skills into one `SKILL.md`
- Breaking or relocating away from `.agents/skills` as the CLI/raw URL source
- Bundling Netlify app `/api/mcp` into the coding plugin
- Automated public marketplace submission (requires human review at Cursor)
