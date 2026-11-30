# Plan: Agent Plugins distribution for template skills

**Status:** proposed  
**Spec:** [Agent Plugins 1.0.0](https://agent-plugins.org/specification)  
**Skill format (unchanged):** [Agent Skills](https://agentskills.io) `SKILL.md`  
**Goal:** Ship all six companion skills as **one** portable plugin, document install/use, and add optional abilities (scripts + MCP) without inventing a second skill format.

---

## 1. Why change distribution

Today skills live under `.agents/skills/` and are installed mainly via:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
npx skills add carlosvin/tanstack-fullstack-ai-template --skill <id>
```

That works, but:

| Pain | Effect |
|------|--------|
| Selective `--skill` installs | Companions arrive incomplete; reciprocity docs push more installs |
| No plugin manifest | Cursor / other clients cannot treat the set as one marketplace unit |
| Thin skill packages | Almost no `scripts/` or plugin MCP — agents only get prose contracts |
| Fallback installer drift | `scripts/skills/install.sh` omits `agentic-ux` |

Agent Plugins solves the packaging gap: **one install → all skills**, still separate `SKILL.md` files with routing. Skills stay modular; the **plugin** is the install atom.

---

## 2. Design principles

1. **One skill format** — keep agentskills.io `SKILL.md`. Do not add YAML skill schemas, Intent package skills, or generated duplicates.
2. **One plugin** — bundle all six skills. Do not publish six plugins or merge into one mega-skill.
3. **Portable first** — root `plugin.json` (Agent Plugins). Cursor-only manifests only if marketplace import requires them, under `extensions` / optional dual packaging — never as a second skill body.
4. **Single source of truth for skill files** — physical trees must live **inside** the plugin root (Agent Plugins forbids symlinks that escape the plugin root). In-repo discovery that still expects `.agents/skills/` uses a **repo-side** symlink *into* the plugin, not the reverse.
5. **Plugin install is primary for consumers**; `npx skills` remains a supported fallback until clients universally load plugins.

---

## 3. Target layout

```text
plugin/                                      # Agent Plugin root (distributable unit)
├── plugin.json                              # Agent Plugins 1.0.0 manifest
├── README.md                                # Consumer: install + how to use
├── LICENSE                                  # MIT (match repo)
├── CHANGELOG.md                             # Plugin bundle changelog (optional; or link Release Please)
├── mcp.json                                 # Phase B — optional architecture helper MCP
├── bin/                                     # Phase B — stdio MCP entry (if added)
│   └── architecture-helper.mjs
├── assets/
│   └── logo.svg                             # Marketplace logo (optional)
└── skills/                                  # Canonical skill trees
    ├── tanstack-promptable-fullstack-app-template/
    │   ├── SKILL.md
    │   ├── references/
    │   │   └── tri-modal-ux.md
    │   └── scripts/                         # Phase B checklists
    ├── observability-and-env/
    ├── reference-tech-stack/
    ├── repository-architecture/
    ├── promptable-ux/
    └── agentic-ux/

.agents/
└── skills -> ../plugin/skills               # Repo-local Agent Skills discovery

.cursor-plugin/
└── marketplace.json                         # Cursor team marketplace entry → source: "plugin"

skills/
├── README.md                                # Updated: plugin-first + npx skills fallback
└── AUTHORING.md                             # Updated: edit plugin/skills, validate plugin
```

### Manifest sketch

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "tanstack-promptable-fullstack",
  "version": "0.1.0",
  "description": "Architecture contract and companion skills for TanStack Start AI-promptable apps (schemas, repositories, loaders, prompt UX, agentic shell).",
  "author": {
    "name": "Carlos Martin-Sanchez",
    "url": "https://github.com/carlosvin"
  },
  "homepage": "https://github.com/carlosvin/tanstack-fullstack-ai-template/tree/main/plugin",
  "repository": "https://github.com/carlosvin/tanstack-fullstack-ai-template",
  "license": "MIT",
  "keywords": [
    "tanstack",
    "tanstack-start",
    "agent-skills",
    "promptable",
    "fullstack"
  ]
}
```

**Versioning:** plugin `version` tracks the **bundle** (align with `package.json` / Release Please app version, or a dedicated plugin SemVer bumped when any skill contract changes). Individual skill `metadata.version` stays for contract churn inside each `SKILL.md`. Document the rule in AUTHORING.md: bump plugin version whenever any published skill frontmatter `metadata.version` bumps or MCP/scripts change.

**Name constraints:** lowercase, kebab/period, no `--` — `tanstack-promptable-fullstack` is valid.

---

## 4. Phased implementation

### Phase A — Package + docs (minimum shippable)

**Outcome:** Spec-conformant plugin; skills still validated; consumers can install via plugin *or* `npx skills`; docs explain both.

| Step | Work |
|------|------|
| A1 | Create `plugin/` with `plugin.json`, `LICENSE`, `README.md` |
| A2 | Move `.agents/skills/*` → `plugin/skills/*` (preserve git history with `git mv`) |
| A3 | Add `.agents/skills` → `../plugin/skills` symlink; confirm Waza, `skills:check`, skill evals, and Cloud agents still resolve paths |
| A4 | Update `.waza.yaml`, `scripts/skills/*`, AGENTS.md, `skills/README.md`, `skills/AUTHORING.md`, root README “Use the Agent Skill” to point at canonical paths |
| A5 | Fix `scripts/skills/install.sh` to include `agentic-ux` and pull from `plugin/skills` |
| A6 | Add `.cursor-plugin/marketplace.json` listing `source: "plugin"` for team marketplace import |
| A7 | CI: validate `plugin.json` against the published schema; assert `plugin/skills` directory set equals published skill ids; fail if `.agents/skills` is not the symlink |
| A8 | Rewrite companion sections: **“Companion skills (load when relevant)”** — prefer “load” over “install if missing”; keep `npx skills` one-liners as **fallback** when the consumer is not using the plugin |

**Docs to ship in A (consumer-facing):**

- `plugin/README.md` — install + usage (see §5)
- `skills/README.md` — plugin-first, then `npx skills`
- Short AGENTS.md “Skill loading” rewrite

**Out of scope for A:** MCP, new scripts, marketplace public submission (can be a follow-up PR after A lands).

### Phase B — Ability upgrades

**Outcome:** Agents can *run* helpers, not only read contracts.

| Upgrade | Detail |
|---------|--------|
| **B1 — Skill scripts** | Add `scripts/` under the architecture (and optionally UX) skills: e.g. print Architecture Checklist, per-entity 3-UX file checklist, companion presence check against a target tree. Keep scripts small Node/shell tools with `--help`; reference them from `SKILL.md` “Verification” / “How to use”. |
| **B2 — Leaner SKILL.md via references** | Move long seams (already started with `tri-modal-ux.md`) into `references/` so discovery descriptions stay tight and agents load depth on demand. |
| **B3 — Plugin MCP (stdio)** | Optional `mcp.json` + `./bin/architecture-helper.mjs` exposing tools such as `list_skills`, `get_skill_routing`, `architecture_checklist`, `ux_choice_prompt`. No secrets. Use `${PLUGIN_ROOT}` in portable config; document that Cursor may need `${CURSOR_PLUGIN_ROOT}` — prefer **plugin-relative `./bin/...`** so both work without env expansion on `command`. |
| **B4 — Eval coverage** | Extend skill evals / Waza tasks for “plugin install implies all companions present” and for any new script/MCP tool descriptions. |

**Do not** put the app’s `/api/mcp` (product runtime) into the coding-agent plugin. That server is for deployed chat tools, not for authoring agents.

### Phase C — Distribution & discovery

| Step | Work |
|------|------|
| C1 | Test local plugin load (`~/.cursor/plugins/local` or client-equivalent) |
| C2 | Team marketplace: Import from Repo → install project-scoped |
| C3 | Optional: submit to Cursor Marketplace when packaging is stable |
| C4 | Announce in README / blog: plugin-first install; keep `npx skills` documented |
| C5 | Revisit whether selective `--skill` remains encouraged (likely: discourage; plugin or full `npx skills` only) |

---

## 5. How to use the plugin (documentation to publish)

> Draft copy for `plugin/README.md` and the top of `skills/README.md`. Edit paths/commands only if client UIs change.

### What you get

Installing **`tanstack-promptable-fullstack`** loads **all** of these skills (still separate; the agent picks by description routing):

| Skill | Use when |
|-------|----------|
| `tanstack-promptable-fullstack-app-template` | Entities, schemas, routes, AI tools, auth, server boundaries |
| `observability-and-env` | Env parse, logging, Sentry, `shellSession` |
| `reference-tech-stack` | Which packages this template uses |
| `repository-architecture` | Collection repos, indexes, lifetime |
| `promptable-ux` | Side or prompt-first chrome, mobile first, assistant markdown |
| `agentic-ux` | Fully agentic tool-only shell |

You do **not** need per-skill companion installs when the plugin is enabled.

### Install (Cursor)

1. **Team marketplace:** Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo → `https://github.com/carlosvin/tanstack-fullstack-ai-template`.
2. Open **Customize** → find **tanstack-promptable-fullstack** → **Install** (project or user scope).
3. Confirm skills appear in the agent’s skill list (six skills from one plugin).

**Local develop / test:** clone the repo (or copy `plugin/`) into the client’s local plugins directory so `plugin.json` is at that package root.

### Install (other Agent Plugins clients)

Point the client at the `plugin/` directory (or a release archive of that directory). The client must load Agent Plugins 1.0.0 (`plugin.json` `$schema`). Skills are discovered as immediate children of `skills/` with `SKILL.md`.

### Fallback (Agent Skills CLI)

If your client has no plugin loader yet:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
```

Prefer installing **all** skills. Avoid `--skill` unless you are debugging a single skill file.

### Using this repo as the app

No install step: `.agents/skills` resolves to `plugin/skills`. Cloud and local agents that scan `.agents/skills/` keep working.

### How the agent should behave after install

1. Read **Skill routing** / frontmatter `USE FOR` / `DO NOT USE FOR` — load the matching skill (not all bodies at once).
2. For architecture work: Core Contract + Architecture Checklist in the parent skill.
3. When UX is unclear: **Choose a UX** — ask and wait (`side` / `prompt-first` / `agentic`).
4. After mutations to the contract: authors run `pnpm skills:check` and `pnpm skills:waza` in this repo.

### Example prompts

- “What Core Contract items must I not violate?”
- “Add a domain entity across schemas, repository, server functions, routes, and AI tools.”
- “Should this deployment be side, prompt-first, or agentic? Ask if unclear.”
- “Which validator and UI kit does the reference tech stack pick?”

### Uninstall / updates

Follow the client’s plugin uninstall/update UI. Bundle version is `plugin.json` `version`. After updates, start a new agent session so skill lists refresh.

---

## 6. Tooling & CI changes

| Artifact | Change |
|----------|--------|
| `getSkillPaths()` | Resolve `plugin/skills` as canonical; treat `.agents/skills` as alias |
| `pnpm skills:check` | Validate companion reciprocity against canonical tree; optionally assert plugin ↔ symlink |
| `pnpm skills:waza` / `.waza.yaml` | `paths.skills: plugin/skills` (or keep `.agents/skills` if symlink is reliable for Waza) |
| New `pnpm skills:plugin-check` | AJV (or similar) validate `plugin.json` (+ `mcp.json` when present); list skills; schema `$schema` const |
| `.github/workflows/skills.yml` | Run plugin-check on PRs |
| Skill evals | Path updates; add “all six present under plugin” |
| Release Please | Decide: bump plugin version with app release, or separate manifest bump in skill PRs |

---

## 7. Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Symlink ignored on some OS / zip exports | CI asserts symlink; Windows contributors use Developer Mode or checkouts that preserve links; release artifact is the `plugin/` directory with real files |
| `npx skills` still looks only at `.agents/skills` | Keep symlink; verify with `npx skills … --list` after move |
| Cursor marketplace expects `.cursor-plugin/plugin.json` | Phase A marketplace.json + Agent Plugin `plugin.json`; if import fails, add a thin Cursor manifest that only points at the same `skills/` (no duplicated skill text) |
| Token budget / six skills always installed | Routing descriptions already constrain load; Phase B moves depth to `references/` and scripts |
| Dual docs drift | Single consumer doc in `plugin/README.md`; `skills/README.md` links to it |
| MCP expands scope too early | Phase B optional behind `mcp.json` absence = valid; ship skills-only first |

---

## 8. Success criteria

- [ ] `plugin/plugin.json` validates against Agent Plugins 1.0.0 schema
- [ ] All six skills discoverable under `plugin/skills/*/SKILL.md`
- [ ] `.agents/skills` symlink keeps in-repo agents, Waza, and evals green
- [ ] `pnpm skills:check`, `pnpm test:skill-evals`, `pnpm skills:waza` pass
- [ ] Consumer docs describe plugin install as primary and `npx skills` as fallback
- [ ] Companion sections no longer require six separate installs when using the plugin
- [ ] (Phase B) At least one script or MCP tool improves agent ability beyond prose
- [ ] (Phase C) One successful install path verified in Cursor (local or team marketplace)

---

## 9. Suggested PR sequence

1. **docs-only (this plan)** — land `docs/agent-plugins-distribution-plan.md` for review.
2. **Phase A** — move skills, add `plugin.json`, symlink, CI, README/AGENTS updates.
3. **Phase B** — scripts / references / optional MCP.
4. **Phase C** — marketplace verification + announce.

Do not mix Phase B MCP with the Phase A path move in one PR if review surface would obscure the layout change.

---

## 10. Explicit non-goals

- Replacing Agent Skills with another skill schema
- Merging six skills into one `SKILL.md`
- Bundling Netlify / app `/api/mcp` into the coding plugin
- Making Cursor-only rules the source of architecture truth (AGENTS.md + skills remain)
- Hand-editing SemVer in unrelated feature PRs beyond the plugin/skill version rules above
