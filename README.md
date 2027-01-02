# TanStack AI-Promptable Full-Stack Template

Opinionated [TanStack Start](https://tanstack.com/start) starter for **AI-promptable** apps: one tools→repository schema pipeline and server-function path powers both the UI and the AI tools. External services sit behind interfaces (DB, AI, observability). Seed data means `pnpm dev` works with zero config.

**[Live Demo — side](https://fullstack-promptable-app-example.netlify.app)** · **[Live Demo — prompt-first](https://fullstack-promptable-prompt-first.netlify.app)** · **[Live Demo — agentic](https://fullstack-promptable-agentic.netlify.app)** · **[Blog](building-ai-promptable-fullstack-apps.md)**

## Why this exists

Most full-stack apps rebuild the same foundation every time — auth, data access, UI shell, observability, and AI plumbing — before any product code lands. This template freezes those decisions so you ship domain features from day one, without rewriting when you leave the prototype stage.

## What you get

- **Prototype → MVP without rewrites** — start on the in-memory seed repository; flip seed ↔ Mongo via env (`REPOSITORY_TYPE` / `MONGODB_URI`). Other stores implement `Repository`. Same interfaces, routes, and AI tools.
- **One code path for UI + AI** — tools call the same server functions as loaders and forms, so auth, validation, and errors stay consistent.
- **Solid boundaries** — schemas as source of truth; repository / AI / observability interfaces; URL-as-state and loaders-first for scalable, bookmarkable UI.
- **Agent-ready** — published [Agent Skills](https://agentskills.io) encode the architecture contract so scaffolding and refactors stay aligned.

## Three UX modes, one codebase

Pick one experience per deployment (`PROMPT_CONCEPT`). Same schemas, repositories, and tools underneath. Chat chrome mounts only when an AI provider is configured.

| Mode | Best for | What the user sees | Demo |
|------|----------|--------------------|------|
| **side** (default) | Product apps with domain screens | Routes + header; AI chat in a right drawer until opened | [side](https://fullstack-promptable-app-example.netlify.app) |
| **prompt-first** | Conversation-led workflows | Bottom prompt bar and conversation stage, same domain routes | [prompt-first](https://fullstack-promptable-prompt-first.netlify.app) |
| **agentic** | Tool-only / agent shells | Thin shell; views rendered from tool / A2UI data — no hand-built domain screens | [agentic](https://fullstack-promptable-agentic.netlify.app) |

Multi-site Netlify wiring: [Deploy demos](#deploy-demos).

**Share a prompt:** open the share menu on a submitted user message and copy an auto-run or prefill link. Auto-run appends once when chat is idle; prefill requires Send. Links share text and the current page, not conversation history. Do not include confidential text in URLs. Generic recipe: [Shared prompt links](.agents/skills/promptable-ux/SKILL.md#shared-prompt-links).

## Opinionated stack

Defaults for the reference app — swappable at the [interface boundary](#swappable-layers).

| Concern | Default |
|---------|---------|
| Framework / routing / AI | [TanStack Start](https://tanstack.com/start) · [Router](https://tanstack.com/router) · [AI](https://tanstack.com/ai) (`AIAdapterService` + any `@tanstack/ai-*`; this repo: Gemini → OpenAI/Gateway → Azure) |
| UI | [Mantine](https://mantine.dev/) |
| Validation | [Zod](https://zod.dev/) |
| Data | [MongoDB](https://www.mongodb.com/) + in-memory seed |
| Auth | [jose](https://github.com/panva/jose) (JWT header) |
| Observability | [Sentry](https://sentry.io/) + pino (optional / no-op) |
| Test / lint | [Vitest](https://vitest.dev/) · [Playwright](https://playwright.dev/) · [Biome](https://biomejs.dev/) |
| Deploy | [Netlify](https://www.netlify.com/) (Nitro SSR) |

## Path to production

1. `pnpm install && pnpm dev` — seed data, no DB or API keys required.
2. Define domain schemas and the entity end-to-end (repository → server functions → routes).
3. Expose the same server functions as AI tools.
4. For a durable deploy: set `MONGODB_URI` and leave `REPOSITORY_TYPE` unset (or `mongo` — an explicit `seed` overrides the URI); set `AUTH_JWT_SECRET` (HS256, min 32 chars; wins if both are set) or `AUTH_JWKS_URL` (+ `AUTH_JWT_ISSUER`) so signed `Authorization` headers are trusted; optionally an AI provider key and `SENTRY_DSN`. Without a JWT verifier, the demo `test-auth` cookie is a write-capable identity — set a verifier before any shared or Mongo-backed deploy (unauthenticated requests then become anonymous and mutations return 401).

Details: [Extending the Template](#extending-the-template) · [Using This Template](#using-this-template).

## Quick start

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Docker: `docker build -t my-app . && docker run --rm -p 3000:3000 my-app`.

## Install the plugin (no clone)

Install the **whole** Agent Plugin (`tanstack-promptable-fullstack` — all six skills **and** architecture MCP). No repo checkout.

**Claude Code**

```bash
claude plugin install tanstack-promptable-fullstack --marketplace carlosvin/tanstack-fullstack-ai-template
```

**Codex**

```bash
codex plugin marketplace add carlosvin/tanstack-fullstack-ai-template
codex plugin add tanstack-promptable-fullstack@tanstack-fullstack-marketplace
```

**GitHub Copilot CLI**

```bash
copilot plugin marketplace add carlosvin/tanstack-fullstack-ai-template
copilot plugin install tanstack-promptable-fullstack@tanstack-fullstack-marketplace
```

**VS Code (Copilot Chat)**

Run `Chat: Open Customizations` → **Browse** / **Plugins** → add marketplace `carlosvin/tanstack-fullstack-ai-template` (or `https://github.com/carlosvin/tanstack-fullstack-ai-template.git`) → install **tanstack-promptable-fullstack**.

**Cursor**

Customize → Plugins → add marketplace `https://github.com/carlosvin/tanstack-fullstack-ai-template` → install **tanstack-promptable-fullstack**.

Or stage the local plugin folder:

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- --cursor-only
```

**OpenCode**

OpenCode has no built-in Agent Plugins marketplace. Stage the plugin, then load it with a community client, **or** install skills only:

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash -s -- --opencode-only
# then wire @hamzaibili/opencode-agent-plugins (or equivalent) to ~/.agents/plugins/

# skills-only alternative:
npx skills add carlosvin/tanstack-fullstack-ai-template -a opencode -y
```

**Auto (detect CLIs + local staging)**

```bash
curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
```

From a checkout: `pnpm skills:plugin-install`. Full detail: **[plugin/README.md](./plugin/README.md)**.

Skills source of truth: `.agents/skills/*/SKILL.md` (mirrored into `plugin/skills/`). Using **this repo as the app** needs no install. Skills-only fallback (`npx skills add …`) and per-skill roles: **[skills/README.md](./skills/README.md)**. Ops: **[AGENTS.md](./AGENTS.md)**.

**Ask your agent:**

- "What are the core contract items in the TanStack fullstack skill I must not violate?"
- "Add a new domain entity following this template’s schema layers, repository, server functions, routes, and AI tools."
- "Should any of my nested routes move shared `beforeLoad` or loader work to a parent layout?"

**What the skill enforces:** one tools-layer schema for UI and AI; thin routes with loaders and URL search state; POST mutations with auth + invalidation; repository capabilities as tools plus client `navigate` / `invalidateRouter`; parent layouts own shared work; preserve TypeScript inference after parse.

## Architecture

Layers with clear interface boundaries — the interfaces are the contract; implementations are your choice. Diagrams below are [Mermaid](https://mermaid.js.org/) flowcharts — GitHub and other Mermaid-capable viewers render them as visuals (raw Markdown still shows the diagram source).

### High-level layers

```mermaid
flowchart TB
    subgraph Client ["Client Layer"]
        direction LR
        Pages["Pages and Components"]
        Chat["AI Chat"]
    end

    subgraph Mid ["Middleware"]
        direction LR
        AuthMW["Auth JWT"]
        InvMW["Invalidate client-only"]
    end

    subgraph Server ["Server Function Layer"]
        direction LR
        GET["Queries GET"]
        POST["Mutations POST"]
        SSE["Chat API SSE"]
    end

    subgraph Boundary ["Interface Boundary - swap anything below"]
        direction LR
        Repo["Repository"]
        AI["AIAdapterService"]
        Obs["ObservabilityService"]
    end

    subgraph Impl ["Implementations swappable"]
        direction LR
        DB["MongoDB / Postgres / ..."]
        LLM["Any TanStack AI adapter"]
        Mon["Sentry / Datadog / ..."]
    end

    Schemas["Schemas Zod / ArkType / Valibot"]

    Client --> Mid --> Server
    Server --> Boundary
    Boundary --> Impl
    Schemas -.-> Server
    Schemas -.-> Boundary
```

### Detailed data flow

UI routes and the AI chat share the same server functions; tools and loaders both go through the repository / AI / observability interfaces.

```mermaid
flowchart TB
    subgraph client ["Client Browser"]
        UILib["UI Components"]
        Router["TanStack Router"]
        ChatUI["AI Chat"]
    end

    subgraph middleware ["Middleware"]
        Auth["Auth Middleware"]
        Invalidate["Invalidate client-only"]
    end

    subgraph serverFns ["Server Functions"]
        Queries["Queries GET"]
        Mutations["Mutations POST"]
        ChatAPI["Chat API SSE"]
        Tools["AI Tools"]
    end

    subgraph interfaces ["Interface Boundaries"]
        RepoInterface["Repository"]
        AIInterface["AIAdapterService"]
        ObsInterface["ObservabilityService"]
    end

    subgraph implementations ["Swappable Implementations"]
        direction LR
        MongoDB["MongoDB"]
        SeedRepo["Seed in-memory"]
        AIAdapters["TanStack AI adapters"]
        Sentry["Sentry"]
        NoOp["No-op"]
    end

    Zod["Zod Schemas"]

    Router --> Queries
    ChatUI --> ChatAPI
    UILib --> Mutations

    ChatAPI --> AIInterface
    ChatAPI --> Tools
    Tools --> Queries
    Tools --> Mutations

    Queries --> RepoInterface
    Mutations --> RepoInterface
    Queries --> ObsInterface
    Mutations --> ObsInterface

    RepoInterface --> MongoDB
    RepoInterface --> SeedRepo
    AIInterface --> AIAdapters
    ObsInterface --> Sentry
    ObsInterface --> NoOp

    Zod -.-> Queries
    Zod -.-> Mutations
    Zod -.-> RepoInterface
    Auth -.-> Queries
    Auth -.-> Mutations
    Invalidate -.-> Mutations
```

### Three UX modes, one stack

Same schemas, repositories, and tools. **Agentic** is the simplest foundational chat + A2UI surface; **prompt-first** and **side** extend that exact core with routes and navigation tools (`PROMPT_CONCEPT`).

```mermaid
flowchart TB
    subgraph SharedCore ["Shared Agentic Core (All 3 UX Modes)"]
        CorePrompt["AGENTIC_SYSTEM_PROMPT"]
        ViewTools["showTasksView + showTaskView"]
        Catalog["Mantine 9 + @mantine/charts A2UI catalog"]
        Thread["AgenticMessageItems + AgenticA2uiSurface"]
        CorePrompt --> ViewTools --> Catalog --> Thread
    end

    SharedCore --> Agentic["agentic<br/>thin shell + Settings modal"]
    SharedCore --> PromptFirst["prompt-first<br/>conversation stage + routes"]
    SharedCore --> Side["side / app-first<br/>chart dashboard + drawer"]
```

### Swappable Layers

| Layer | Interface | Default | Alternatives |
|-------|-----------|---------|-------------|
| **Database** | `Repository` | [MongoDB](https://www.mongodb.com/) | [Postgres](https://www.postgresql.org/), [DynamoDB](https://aws.amazon.com/dynamodb/), [Supabase](https://supabase.com/), in-memory |
| **AI Provider** | `AIAdapterService` | This repo: Gemini → OpenAI / Gateway → Azure (`@tanstack/ai-gemini` + `@tanstack/ai-openai`) | Any [TanStack AI](https://tanstack.com/ai) `@tanstack/ai-*` adapter ([Anthropic](https://www.anthropic.com/), [OpenRouter](https://openrouter.ai/), [Ollama](https://ollama.com/), Groq, Grok, …) |
| **Observability** | `ObservabilityService` | [Sentry](https://sentry.io/) | [Datadog](https://www.datadoghq.com/), [OpenTelemetry](https://opentelemetry.io/), no-op |
| **UI Library** | — (component layer) | [Mantine](https://mantine.dev/) | [shadcn/ui](https://ui.shadcn.com/), [Chakra](https://chakra-ui.com/), [Ant Design](https://ant.design/), [Radix](https://www.radix-ui.com/) |
| **Schema Validation** | — ([Standard Schema](https://github.com/standard-schema/standard-schema)) | [Zod](https://zod.dev/) | [ArkType](https://arktype.io/), [Valibot](https://valibot.dev/), [Effect Schema](https://effect.website/docs/schema/introduction/) |

Zod is the default for ecosystem reach; any Standard Schema library works at the same boundaries. Zod v4 field metadata (formatting, units) helps both UI and AI tool hints.

### Key Design Decisions

- **Repository pattern** — all data access through an interface; seed ↔ Mongo via env; other stores implement `Repository`.
- **Auth + invalidation middleware** — JWT → typed access ticket; POST mutations chain `requireAuthMiddleware` and `invalidateMiddleware` so the client refreshes without manual `router.invalidate()`.
- **Promptable by default** — AI tools wrap the same server functions via `createSafeServerTool()`; client tools (`navigate`, `invalidateRouter`) run in the browser; optional MCP at `/api/mcp`.
- **URL-aware AI** — chat sends browser location so “this task” resolves to the page in view.
- **Schemas = source of truth** — tools-layer and repository-layer schemas with `.describe()`; types inferred; JSON Schema flows to tools.
- **URL-as-state + loaders-first** — filters/selections in search params; data in route loaders (caching, SSR, no `useEffect` fetch).
- **Observability as a plugin** — no DSN → no-op; swap the `ObservabilityService` implementation when needed.

## Project Structure

```
src/
├── start.ts                    # Global middleware registration
├── router.tsx                  # Router + client observability
├── middleware/
│   ├── auth.ts                 # JWT → AuthContext
│   ├── requireAuth.ts          # Function middleware for mutations (401 if not logged in)
│   └── invalidate.ts           # POST → router.invalidate()
├── routes/                     # File-based routes (pages)
├── components/                 # React components
├── services/
│   ├── schemas/schemas.ts      # Tools-layer Zod schemas
│   ├── schemas/repository.ts   # Repository-layer Zod schemas
│   ├── repository/             # Interface + Seed + Mongo implementations
│   ├── api/serverFns.ts        # Server functions (TanStack Start)
│   ├── ai/
│   │   ├── types.ts            # AIAdapterService interface
│   │   ├── adapter.ts          # AIAdapterService factory (Gemini → OpenAI/Gateway → Azure)
│   │   └── tools.ts            # AI tool definitions
│   ├── observability/
│   │   ├── types.ts            # ObservabilityService interface
│   │   ├── sentry.ts           # Sentry implementation
│   │   ├── noop.ts             # No-op implementation
│   │   └── getObservability.ts # Factory
│   └── db/mongoClient.server.ts # MongoDB singleton (server-only)
├── utils/
│   ├── auth.ts                 # requireAuth(), requireGroup()
│   ├── httpError.ts            # HttpError class
│   └── jwt.server.ts           # JWT verify / decode (server-only)
├── constants/                  # Shared enums
└── test-utils/                 # Vitest helpers

e2e/                               # Playwright E2E tests (seed + JWT fixtures)
```

## Environment Variables

See [`.env.example`](.env.example) for the full list.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MONGODB_URI` | No | — | MongoDB connection string. If absent, seed repo is used. |
| `MONGODB_DB_NAME` | No | `app-db` | Database name. |
| `REPOSITORY_TYPE` | No | auto | `seed` or `mongo`. Auto-detected from `MONGODB_URI`. |
| `PROMPT_CONCEPT` | No | `side` | UX shell: `side`, `prompt-first`, or `agentic`. |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | No | — | Gemini (first match). `GOOGLE_API_KEY` is an accepted alias. |
| `OPENAI_API_KEY` / `NETLIFY_AI_GATEWAY_*` | No | — | OpenAI / Netlify AI Gateway (second match). Gateway key/base URL auto-injected on Netlify. |
| `AZURE_OPENAI_*` | No | — | Azure OpenAI (third match; needs endpoint). Chat chrome optional until any provider is set — see `.env.example`. |
| `SENTRY_DSN` | No | — | Observability disabled without it. |
| `AUTH_JWT_SECRET` / `AUTH_JWKS_URL` | No* | — | Verifier for signed bearer JWTs (`exp` required). Secret: HS256, min 32 chars, wins over JWKS. JWKS needs `AUTH_JWT_ISSUER`. |
| `AUTH_HEADER_NAME` | No | `Authorization` | HTTP header containing the JWT. |
| `AUTH_ALLOW_UNSIGNED_TOKENS` | No | `false` | Dev-only `alg:none` when no verifier is set. Never enable on a shared deploy; rejected in production. |

* Required for production identity — without a verifier the demo cookie can mutate data. Demo Netlify sites may keep `REPOSITORY_TYPE=seed`; real apps should use Mongo as above.

## Extending the Template

### Adding a New Entity (End-to-End)

1. **Schema**: Add Zod schemas in `src/services/schemas/schemas.ts` with `.describe()` on every field.
2. **Repository**: Add methods to the `Repository` interface in `types.ts`. Implement them in `seedRepository.ts` and in the owning Mongo collection repository. Delegate from `mongoRepository.server.ts`. Declare indexes in that collection owner’s `createIndexes()`.
3. **Server Functions**: Add `createServerFn` wrappers in `src/services/api/serverFns.ts`. Chain `.middleware([requireAuthMiddleware, invalidateMiddleware])` on mutations.
4. **AI Tools**: Expose methods as tools in `src/services/ai/tools.ts` via `createSafeServerTool()`. Keep `navigationManifest.ts` aligned with routes; send `browserContext` from the chat client.
5. **Routes**: Create route files under `src/routes/`. Use loaders to fetch data.
6. **Tests**: Unit-test the seed repository; add E2E coverage in `e2e/` for new routes.

### Swapping layers

- **Database** — implement `Repository`, construct it in `ensureRepository()`, inject via `repositoryMiddleware`.
- **AI** — wrap a `@tanstack/ai-*` adapter in `AIAdapterService` and update `adapter.ts` (AGENTS.md §8).
- **Observability** — implement `ObservabilityService`; update `getObservability.ts` and `instrument.server.mts`.
- **UI** — replace Mantine imports; repository / server functions / middleware stay unchanged.

## Scripts

```bash
pnpm dev           # Dev server on port 3000
pnpm build         # Production build
pnpm start         # Run production server
pnpm test          # Unit tests (Vitest)
pnpm test:e2e      # E2E tests (Playwright, seed data)
pnpm lint          # Biome + typecheck + skill checks
pnpm format        # Auto-format (Biome)
pnpm skills:check          # Companion reciprocity + install commands
pnpm skills:plugin-install # Install/stage Agent Plugin for detected harnesses
pnpm skills:waza           # Waza skill readiness + mock evals
```

## Using This Template

### Option A: Clone and Build (New Project)

```bash
git clone https://github.com/carlosvin/tanstack-fullstack-ai-template.git my-app
cd my-app
rm -rf .git && git init
pnpm install
pnpm dev
```

Then follow [Path to production](#path-to-production) and [Adding a New Entity](#adding-a-new-entity-end-to-end).

### Option B: AI-assisted (skill)

See [Install the plugin (no clone)](#install-the-plugin-no-clone). Contributor workflow: **[skills/AUTHORING.md](./skills/AUTHORING.md)**.

### Option C: Adopt Incrementally (Existing Project)

Each layer is independently valuable:

1. Schema layer with `.describe()` metadata
2. `Repository` interface for data access
3. Server functions + `processResponse()`
4. Auth middleware + typed access ticket
5. `ObservabilityService`
6. AI tools over the same server functions
7. Loaders + URL search params instead of `useEffect` / local page state

### Deploy demos

One codebase, three Netlify sites — set `PROMPT_CONCEPT` and a distinct `DISPLAY_NAME` per site (`side` / `prompt-first` / `agentic`). Same build as `netlify.toml`. Helper scripts: `scripts/netlify/setup-prompt-first-site.sh`, `scripts/netlify/setup-agentic-site.sh`. Enable **Deploy Previews** and disable **Branch deploys** so each PR gets one preview URL per UX mode.

These demo sites may use `REPOSITORY_TYPE=seed` for zero-ops previews. For a production app on Netlify, follow [Path to production](#path-to-production): Mongo (`MONGODB_URI`, not `seed`) plus a JWT verifier.

## License

MIT
