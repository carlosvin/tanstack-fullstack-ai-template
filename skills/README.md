# TanStack Promptable Fullstack skills

This repo ships **[Agent Skills](https://agentskills.io)** — one `SKILL.md` per skill directory, nothing else.

**Distribution (no clone):** `npx skills add carlosvin/tanstack-fullstack-ai-template` installs all companions into any harness. Optional Cursor Agent Plugin + MCP: [`plugin/`](../plugin/) via marketplace or `installPlugin.sh` — **[plugin/README.md](../plugin/README.md)**. **`.agents/skills/` remains the source of truth**; `plugin/skills/` is a synced mirror (`pnpm skills:sync-plugin`). Plan: **[docs/agent-plugins-distribution-plan.md](../docs/agent-plugins-distribution-plan.md)**.

- **`tanstack-promptable-fullstack-app-template`** — **architecture contract**: interface-first services, three schema layers, loader-first routes, URL-as-state, AI tool coverage, server/client boundaries, middleware-inferred request context. **Vendor-agnostic** for UI kits and observability SDKs. Prompt chrome lives in `promptable-ux`.
- **`observability-and-env`** — **companion recipe**: centralized env parsing, structured logging + error-tracking bootstrap behind `ObservabilityService`, `webEnvMiddleware`, and `getBrowserShellSession` (no `window.__ENV__`).
- **`reference-tech-stack`** — **opinionated defaults** for *this* template: Zod, Mantine, lucide-react, MongoDB + seed, jose JWT, OpenAI adapter, pino + Sentry, react-markdown, Biome, Vitest, Playwright, Netlify.
- **`repository-architecture`** — **language-agnostic repository architecture**: injected collection owners, indexes, stale-data cleanup, and resource lifetime (TypeScript `AsyncDisposable`, Java `AutoCloseable`, Python context-manager magic methods).
- **`promptable-ux`** — **shared prompt UX**: mobile first, assistant markdown, and two concepts that differ only in prompt placement. **Promptable UI (side)** hides the prompt in a side or bottom panel (this reference app). **Prompt-first** keeps the prompt on screen and drills from an overview down the page.
- **`agentic-ux`** — **fully agentic UX**: a thin prompt shell with no domain screens. Mantine task views are declarative A2UI surfaces (`@a2ui-bridge/react` `Surface` plus a Mantine 9 catalog). The shell hero asks for views, list answers stay one sentence, a demo visitor is not an assignee filter, and a card that names one item opens that detail view directly.

Operational how-to (file paths, snippets, validation commands) still lives in **[AGENTS.md](../AGENTS.md)**.

## Which skill to load

| You're working on… | Load |
|--------------------|------|
| New entity, routes, schemas, AI tools, auth, import protection | `tanstack-promptable-fullstack-app-template` |
| Logging, error tracking, `instrument.*.mts`, `src/env/`, env leaks, `shellSession` | `observability-and-env` |
| "Which package does this template use?" / match the demo app | `reference-tech-stack` |
| Collection repositories, indexes, stale-data cleanup, resource lifetime | `repository-architecture` |
| Prompt chrome, mobile first, assistant markdown, prompt-first vs side panel | `promptable-ux` |
| Fully agentic shell, A2UI surface, Mantine catalog, dynamic tool UI | `agentic-ux` |
| Scaffolding this template as-is | Architecture + `reference-tech-stack` + `promptable-ux` (+ observability when touching env; repository-architecture when splitting repositories) |

Keep them **separate**. The parent skill states architecture **invariants** and which stack pieces are **swappable**; `reference-tech-stack` names this repo's vendors; `observability-and-env` owns the env/logging setup recipe; `repository-architecture` owns how repositories are split, indexed, cleaned up, and disposed; `promptable-ux` owns shared layout rules and the two prompt concepts; AGENTS.md owns day-to-day ops.

**Use them when** you scaffold or extend a TanStack Start app from this pattern, migrate an existing app, or need agents to follow current TanStack docs instead of guessing.

## Install (no clone, any harness): `npx skills`

[skills](https://github.com/vercel-labs/skills) copies Agent Skills from this GitHub repo into your agent’s skills directory (Cursor, Claude Code, Codex, Windsurf, and others). **No clone required.**

Install **all** skills from this repo:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template
```

Target specific harnesses with `-a`. Use `-g` for user-global. `--all` installs every skill to every supported agent without confirmation (and may create dirs for unused harnesses):

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template -a cursor -a claude-code
npx skills add carlosvin/tanstack-fullstack-ai-template -g
npx skills add carlosvin/tanstack-fullstack-ai-template --all
```

Or install one skill:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template --skill tanstack-promptable-fullstack-app-template
npx skills add carlosvin/tanstack-fullstack-ai-template --skill observability-and-env
npx skills add carlosvin/tanstack-fullstack-ai-template --skill reference-tech-stack
npx skills add carlosvin/tanstack-fullstack-ai-template --skill repository-architecture
npx skills add carlosvin/tanstack-fullstack-ai-template --skill promptable-ux
npx skills add carlosvin/tanstack-fullstack-ai-template --skill agentic-ux
```

List what this repo publishes:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template --list
npx skills list
```

Optional: install **globally** (`-g`) so the skills are available in every project:

```bash
npx skills add carlosvin/tanstack-fullstack-ai-template -g
```

See `npx skills add --help` for more agent names and scope flags.

Each `SKILL.md` includes a **Companion skills (install if missing)** section with `npx skills` commands if you only added one skill initially.

### Similar installers

```bash
gh skill install carlosvin/tanstack-fullstack-ai-template
```

### Optional: Cursor Agent Plugin + MCP

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
```

Runs `npx skills` for you and stages the Cursor local plugin when `~/.cursor` exists. From a checkout: `pnpm skills:plugin-install`. Details: **[plugin/README.md](../plugin/README.md)**. Packaging smoke: `pnpm skills:plugin-smoke`.

Using **this repo as-is:** agents that read `.agents/skills/` (Cursor, Codex, Windsurf, and other agentskills.io clients) already see the skills — no extra step.

Manual copy: copy `.agents/skills/<id>/` into your tool’s skills directory (for example `~/.cursor/skills/`).

## Skill files in this repository

Author and commit these files — they are the contract, not generated output:

- `.agents/skills/tanstack-promptable-fullstack-app-template/SKILL.md`
- `.agents/skills/observability-and-env/SKILL.md`
- `.agents/skills/reference-tech-stack/SKILL.md`
- `.agents/skills/repository-architecture/SKILL.md`
- `.agents/skills/promptable-ux/SKILL.md`
- `.agents/skills/agentic-ux/SKILL.md`
- `evals/<id>/` — [Waza](https://microsoft.github.io/waza/) eval suites (CI via `pnpm skills:waza`)

Format: [agentskills.io specification](https://agentskills.io/specification) (`name` + `description` frontmatter; directory name matches `name`).

## Try it

Paste one of these into your agent after install:

- "Follow this repo's TanStack fullstack skill: what are the core contract items I must not violate?"
- "Add a new domain entity using the template's schema layers, repository, server functions, routes, and AI tools."
- "What UI library and validator does the reference tech stack skill pick for this template?"
- "How should a repository own indexes, stale-data cleanup, and connection lifetime?"
- "Should this app use the hidden side prompt, a prompt-first layout, or a fully agentic shell? Ask when it is not clear."
- "Review my nested routes: shared `beforeLoad` / loaders should live on the parent layout — what should move?"

## Contributors

To edit or validate skills, see **[AUTHORING.md](./AUTHORING.md)**.
