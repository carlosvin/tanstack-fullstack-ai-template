# Plan: Agent Plugins distribution for template skills

**Status:** Phase A + B done; Phase C (install smoke / marketplace) remaining  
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
| Companion install commands inside each `SKILL.md` | Keep `npx skills add … --skill <id>` strings; `pnpm skills:check` continues to enforce them. |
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
5. **Plugin install is preferred for new consumers**; `npx skills` remains a supported first-class fallback.

---

## 3. Target layout

```text
.agents/skills/                              # SOURCE OF TRUTH (do not delete / do not symlink away)
├── tanstack-promptable-fullstack-app-template/
│   ├── SKILL.md
│   └── references/tri-modal-ux.md
├── observability-and-env/
├── reference-tech-stack/
├── repository-architecture/
├── promptable-ux/
└── agentic-ux/

plugin/                                      # Agent Plugin root (distributable unit)
├── plugin.json
├── README.md
├── LICENSE
└── skills/                                  # Mirrored trees (no outbound symlinks)
    └── <same six skill ids>/

.cursor-plugin/
└── marketplace.json                         # source: "plugin"

scripts/skills/
├── syncPluginSkills.mjs                     # .agents/skills → plugin/skills
└── validatePlugin.mjs                       # schema + mirror + real .agents/skills dir
```

### Manifest

See `plugin/plugin.json`. Name: `tanstack-promptable-fullstack`. Version tracks the bundle (align with app/`package.json` or bump when any skill contract / plugin packaging changes).

---

## 4. Phased implementation

### Phase A — Package + docs (compat-first) — **this PR**

| Step | Work | Status |
|------|------|--------|
| A1 | `plugin/plugin.json`, `LICENSE`, `README.md` | Done |
| A2 | Mirror skills into `plugin/skills` (do **not** remove `.agents/skills`) | Done |
| A3 | `pnpm skills:sync-plugin` + `pnpm skills:plugin-check` (fail if `.agents/skills` is a symlink or mirror drifts) | Done |
| A4 | Marketplace entry `.cursor-plugin/marketplace.json` | Done |
| A5 | Fix `install.sh` to include `agentic-ux`; keep `.agents/skills` raw URLs | Done |
| A6 | Docs: plugin README + plan + skills README pointers | Done |
| A7 | CI runs `skills:plugin-check` | Done |
| A8 | Keep companion `npx skills` commands unchanged (compat) | Done |

**Explicitly deferred:** rewriting companion headings to “load when relevant” in a way that drops install commands — that would break `skills:check` and selective-install docs. Optional later once plugin is the default install path.

### Phase B — Ability upgrades

| Step | Work | Status |
|------|------|--------|
| B1 | Architecture skill `scripts/print-architecture-checklist.mjs` + `check-companion-presence.mjs` | Done |
| B2 | Optional `plugin/mcp.json` + `plugin/bin/architecture-helper.mjs` (stdio MCP tools) | Done |
| B3 | Vendored Agent Plugins JSON Schemas + AJV in `skills:plugin-check` | Done |
| B4 | More `references/` extraction (`verification.md`) to stay under Waza 10k | Done |

**Do not** bundle app `/api/mcp`. Skill scripts sync into the plugin mirror like any other skill files.

### Phase C — Distribution

Local plugin load, team marketplace smoke, optional public marketplace submit, README announce plugin-first while keeping `npx skills`.

---

## 5. How to use the plugin

Consumer docs live in [`plugin/README.md`](../plugin/README.md). Summary:

- **Primary (new):** install Agent Plugin `tanstack-promptable-fullstack` (Cursor marketplace import of this repo, or point any Agent Plugins client at `plugin/`).
- **Fallback (unchanged):** `npx skills add carlosvin/tanstack-fullstack-ai-template`.
- **This repo:** no install — use `.agents/skills/` as today.

---

## 6. Tooling & CI

| Command | Role |
|---------|------|
| `pnpm skills:check` | Companion reciprocity + `npx skills` install command strings |
| `pnpm skills:sync-plugin` | Copy `.agents/skills` → `plugin/skills` |
| `pnpm skills:plugin-check` | Agent Plugins manifest + mirror integrity + `.agents/skills` is a real directory |
| `pnpm skills:waza` | Unchanged; still reads `.agents/skills` |
| `pnpm test:skills` | Includes `validatePlugin.test.ts` |

Author workflow after editing a skill:

```bash
# edit .agents/skills/<id>/SKILL.md
pnpm skills:sync-plugin
pnpm skills:check && pnpm skills:plugin-check
```

---

## 7. Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Mirror drift | `skills:plugin-check` in lint + Skills workflow |
| Someone “simplifies” by symlinking `.agents/skills` → plugin | `assertAgentsSkillsIsRealDirectory` fails CI |
| Someone symlinks `plugin/skills` → `.agents` | Plugin containment + validatePlugin rejects skill-tree symlinks |
| Dual docs drift | Plugin README is consumer install; skills/README links here |

---

## 8. Success criteria

- [x] `plugin/plugin.json` targets Agent Plugins 1.0.0 schema
- [x] All six skills under both `.agents/skills` and `plugin/skills` with identical content
- [x] `.agents/skills` remains a real directory
- [x] `pnpm skills:check` / `pnpm skills:plugin-check` / plugin unit tests pass
- [x] `pnpm test:skill-evals` green locally; `pnpm skills:waza` when Waza CLI available / CI
- [x] Consumer docs describe plugin + unchanged `npx skills` fallback
- [x] (Phase B) Runnable helpers + optional MCP beyond prose
- [ ] (Phase C) One verified Cursor install path

---

## 9. PR sequence

1. **This PR** — Phase A + B (compat-first packaging, scripts, MCP, references trim).
2. Phase C — marketplace verification + announce (separate follow-up OK).

---

## 10. Non-goals

- Replacing Agent Skills with another schema
- Merging six skills into one `SKILL.md`
- Breaking or relocating away from `.agents/skills` as the CLI/raw URL source
- Bundling Netlify app `/api/mcp` into the coding plugin
