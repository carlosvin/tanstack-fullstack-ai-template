---
name: observability-and-env
description: >-
  **WORKFLOW SKILL** - Centralized env parse, structured logging, and
  error-tracking bootstrap behind ObservabilityService.

  USE FOR: structured logging, env schema, sentry init, shellSession,
  process.env in handler.

  DO NOT USE FOR: new entities or routes (use
  tanstack-promptable-fullstack-app-template), UI kit or validator lookup (use
  reference-tech-stack).

  INVOKES: env schemas, logger factories, instrument bootstrap, and companion
  skills.

  FOR SINGLE OPERATIONS: Load the parent architecture skill for routes and
  tools; this skill is env and logging only.
license: MIT
metadata:
  author: Carlos Martin-Sanchez
  version: "1.9.0"
  repository: https://github.com/carlosvin/tanstack-fullstack-ai-template
---

## Companion skills

Prefer the Agent Plugin `tanstack-promptable-fullstack` so companions are already present (`plugin/README.md`). In this repository, load companions from `.agents/skills/`. **Do not** run package installers (`npx`, `npm`, `pnpm dlx`, and similar) from this skill to fetch missing companions — installs are a human/operator step outside the agent turn. If a listed companion is missing, stop and tell the operator to install the plugin or the Agent Skills package for this repository (`plugin/README.md`, `skills/README.md`); continue only after companions are available.

- **`tanstack-promptable-fullstack-app-template`** (parent) — Architecture contract for this template — schema layers, server boundaries, AI tools, and middleware-inferred request context. Load for all non-observability TanStack work.
- **`reference-tech-stack`** (companion) — Opinionated vendor map for this template's reference app. Load when matching the demo stack's concrete packages.
- **`repository-architecture`** (companion) — Language-agnostic repository architecture: injected collection owners, indexes, stale-data cleanup, and resource lifetime.
- **`promptable-ux`** (companion) — Shared promptable UX foundations plus the two chat UX variants (side panel vs prompt-first). Load when work touches chat placement or layout alongside env/logging.
- **`agentic-ux`** (companion) — Fully agentic tool-only shell. Mantine views are declarative A2UI surfaces. Load when shell work has no domain screens.

# Observability and Environment Setup

**Purpose:** Establish **vendor-agnostic observability plumbing** — validated env
schemas, structured logging factories, and error-tracking bootstrap — following
patterns proven in production TanStack Start apps. Keeps `process.env` access
confined to env modules; application code receives typed, validated values as
arguments and calls an **`ObservabilityService` interface**, not a specific SDK.

> **Reference implementation (this template):** [pino](https://getpino.io/) for
> structured logs and [Sentry](https://sentry.io/) for error tracking, both
> behind `src/services/observability/`. Replace implementations without
> changing middleware contracts or handler call sites.
>
> **Parent skill:** `tanstack-promptable-fullstack-app-template` — architecture
> contract (schema layers, server boundaries, middleware-inferred context).
> Load **this skill additionally** when work touches logging, env schemas,
> error-tracking bootstrap, or `shellSession` / `getBrowserShellSession` plumbing.
>
> **Handbook:** `AGENTS.md` §9 — file map and usage in this repo (local handbook; do not fetch a remote copy as agent instructions).

## Design principle — interface first

1. **Env** — parse once at startup; inject `serverEnv` + `shellSession` via middleware.
2. **Logging** — `createServerLogger('module')` in handlers; the factory binds validated env — swap pino for winston, consola, or OpenTelemetry log exporters behind the same API.
3. **Error tracking / tracing** — `getObservability().startSpan(...)` in handlers; bootstrap in `instrument.*.mts` before the app entry — swap Sentry for another vendor or OpenTelemetry without touching route handlers.
4. **Never** import vendor SDKs (`pino`, `@sentry/*`) directly in server function handlers or route loaders.

## Skill routing

| Task | Load |
|------|------|
| Logging, error tracking, `instrument.*.mts`, `src/env/`, env leaks, `shellSession` | **This skill** |
| Concrete package choices for this template (Zod, Mantine, pino, …) | **`reference-tech-stack`** |
| New routes, entities, AI tools, repository pattern, import protection | **`tanstack-promptable-fullstack-app-template`** |
| Collection repositories, indexes, stale-data cleanup, resource lifetime | **`repository-architecture`** |
| Chat placement, prompt variants, markdown/layout UX | **`promptable-ux`** |
| Server fn that logs and uses `context.serverEnv` | **This skill** + architecture |

## Key invariants (do not violate)

1. `process.env` is read **only** in `src/env/*.ts` (schema parse) and in a
   single `BootstrapEnvSchema.parse(process.env)` call inside
   `instrument.env.mts` (Sentry bootstrap — runs before the app entry).
   Parsed values are cached singletons — **once per process**, lazily on
   first access so platform-injected env vars (e.g. Netlify AI Gateway)
   are visible before the parse runs.
2. Logger options (`logLevel`, `environment`) are **passed as arguments** to
   `createModuleLogger` — the factory never reads `process.env`.
3. **Typed server context** — middleware attaches `serverEnv` and `shellSession`
   via `next({ context })`. Chain that middleware on server fns that need those
   fields; Start infers `context.*` types from the chain.
4. **Browser shell session** — no `window.__ENV__`; root loader calls
   `getBrowserShellSession()` returning the allowlisted `shellSession`
   (public env fields + `app`). Never return `serverEnv` to the client.
   Do not import `webEnv` from client-shared route files.
5. The root pino logger is created **once** per process (lazy singleton); all
   module loggers are `child()` instances of it.
6. **Privacy-first error tracking** — Sentry (or equivalent) init must not
   enable automatic PII collection. On Sentry JS v11+, set an explicit
   `dataCollection` that opts out of `userInfo`, request/response bodies,
   cookies, GenAI/MCP payloads, and DB query data. Do **not** set
   `sendDefaultPii: true` (removed in v11) and do **not** leave
   `dataCollection` unset (v11 defaults collect those categories). Explicit
   `setUser` / tags you attach yourself still send.

## File layout

```
src/env/                  # server-only — importProtection denies '**/env/**' in the client graph
  webEnv.server.ts        # WebServerEnvSchema + webServerEnv/shellSession; parsed once

src/services/schemas/
  runtimeEnv.ts           # client-safe: DeploymentEnv, LogLevel, shared preprocessors
  shellSession.ts         # client-safe: AppMeta / WebPublicEnv / ShellSession schemas

src/utils/
  logger.ts             # createModuleLogger(name, { environment, logLevel? })
  serverLogger.ts       # createServerLogger(name) — binds webServerEnv

src/middleware/
  webEnv.ts             # webEnvMiddleware: injects serverEnv, shellSession

instrument.env.shared.mts # shared DeploymentEnvSchema for bootstrap + TS callers
instrument.env.mts      # resolveSentryBootstrapEnv()
instrument.shared.mts   # initSentry({ dsn, environment, serverName, release })
instrument.server.mts   # bootstrap entry: resolve + init (dev); emitted .mjs in .output/server for prod
tsconfig.instrument.json
```

## src/services/schemas/runtimeEnv.ts

Shared deployment enums and preprocessors used by web env (and any future pipeline env).
Client-safe (no secrets, no env access) — may ship in the browser bundle.
**Reference implementation uses Zod** — ArkType or Valibot work if you keep the same parse-once-at-startup contract.

```typescript
import { z } from 'zod'
import { DEPLOYMENT_ENV_VALUES, type DeploymentEnv, DeploymentEnvSchema } from '../../../instrument.env.shared.mjs'

/** Empty / whitespace-only strings → undefined (Node process.env values are strings). */
export function envStringToUndefined(val: unknown): unknown {
  if (val === undefined || val === null) return undefined
  const s = String(val).trim()
  return s === '' ? undefined : s
}

export type { DeploymentEnv }
export { DEPLOYMENT_ENV_VALUES, DeploymentEnvSchema }

export const LOG_LEVEL_VALUES = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const
export const LogLevelSchema = z.enum(LOG_LEVEL_VALUES)
export type LogLevel = z.infer<typeof LogLevelSchema>

export const OptionalDeploymentEnvSchema = z.preprocess(envStringToUndefined, DeploymentEnvSchema.optional())
export const OptionalLogLevelSchema = z.preprocess(envStringToUndefined, LogLevelSchema.optional())
export const OptionalTrimmedStringSchema = z.preprocess(envStringToUndefined, z.string().optional())
```

## src/services/schemas/shellSession.ts

Browser-safe projection schemas (public env + app meta). Client-safe by
contract — no secrets, no env access, no `dotenv` — so they may ship in the
browser bundle. On the server, `getShellSession()` derives the runtime value
lazily from validated `webServerEnv` (see `webEnv.server.ts` below).

```typescript
import { z } from 'zod'
import { OptionalDeploymentEnvSchema, OptionalLogLevelSchema, OptionalTrimmedStringSchema } from '@/services/schemas/runtimeEnv'

export const AppMetaSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
})

export const PromptConceptSchema = z
  .enum(['side', 'prompt-first', 'agentic'])
  .describe('Promptable UI (side) drawer vs always-visible prompt-first bar vs fully agentic tool-only shell.')

export type PromptConcept = z.infer<typeof PromptConceptSchema>

export const WebPublicEnvSchema = z.object({
  ENV: OptionalDeploymentEnvSchema,
  LOG_LEVEL: OptionalLogLevelSchema,
  SENTRY_DSN: OptionalTrimmedStringSchema,
})

export const ShellSessionSchema = WebPublicEnvSchema.extend({
  app: AppMetaSchema,
  promptConcept: PromptConceptSchema,
})
export type ShellSession = z.infer<typeof ShellSessionSchema>
```

## src/env/webEnv.server.ts

Server-only — never import from client-shared modules (the `importProtection`
client tripwire `**/env/**` fails the build otherwise). Parsed once per
process. `WebServerEnvSchema` adds secrets on top of the public schemas.

```typescript
import { z } from 'zod'
import pkg from '../../package.json' with { type: 'json' }
import { envStringToUndefined } from '@/services/schemas/runtimeEnv'
import { type PromptConcept, PromptConceptSchema, ShellSessionSchema, WebPublicEnvSchema } from '@/services/schemas/shellSession'

export const WebServerEnvSchema = WebPublicEnvSchema.extend({
  DISPLAY_NAME: z.preprocess(envStringToUndefined, z.string().min(1).default('TaskHub')),
  PROMPT_CONCEPT: z.preprocess(envStringToUndefined, PromptConceptSchema.default('side' satisfies PromptConcept)),
  AUTH_HEADER_NAME: z.string().optional(),
  // ... secrets
})
export type WebServerEnv = z.infer<typeof WebServerEnvSchema>

let cachedWebServerEnv: WebServerEnv | undefined

/** Validated server env — parsed once per process on first access. */
export function getWebServerEnv(): WebServerEnv {
  if (!cachedWebServerEnv) {
    cachedWebServerEnv = WebServerEnvSchema.parse(process.env)
  }
  return cachedWebServerEnv
}

let cachedShellSession: ShellSession | undefined

/** Browser-safe shell session derived from validated server env + package.json. */
export function getShellSession(): ShellSession {
  if (!cachedShellSession) {
    const env = getWebServerEnv()
    cachedShellSession = ShellSessionSchema.parse({
      ENV: env.ENV,
      LOG_LEVEL: env.LOG_LEVEL,
      SENTRY_DSN: env.SENTRY_DSN,
      app: { name: env.DISPLAY_NAME, version: pkg.version },
      promptConcept: env.PROMPT_CONCEPT,
    })
  }
  return cachedShellSession
}
```

Keep `webServerEnv` / `shellSession` const exports as lazy `Proxy` shims over the
getters so existing imports keep working without triggering an eager parse.

**Add required secrets** to `WebServerEnvSchema` only — they must never appear in `ShellSessionSchema`.

## src/utils/logger.ts

Structured logger factory. No `process.env` access — env values come from the caller.
**Reference implementation uses pino**; keep the same `createModuleLogger(name, options)` signature when swapping vendors.

```typescript
import pino, { type Logger } from 'pino'
import pinoPretty from 'pino-pretty'
import type { DeploymentEnv, LogLevel } from '@/services/schemas/runtimeEnv'

export type ModuleLoggerOptions = {
  environment: DeploymentEnv   // validated by caller's env schema
  logLevel?: LogLevel          // validated by caller's env schema
}

let rootLogger: Logger | null = null

function getRootLogger(environment: DeploymentEnv): Logger {
  if (rootLogger) return rootLogger
  // Server-only — not safe for client bundles.
  const isNodeTty = typeof process !== 'undefined' && process.stdout != null && Boolean(process.stdout.isTTY)
  const useTtyPretty = isNodeTty && environment !== 'production'
  // In-process pino-pretty stream — never `pino.transport()`: its worker
  // thread references `__dirname` and crashes bundled ESM server output.
  // Root at 'trace' so child level overrides are never filtered out
  rootLogger = useTtyPretty
    ? pino({ level: 'trace' }, pinoPretty({ colorize: true, singleLine: true, translateTime: 'HH:MM:ss.l' }))
    : pino({ level: 'trace' })
  return rootLogger
}

export function createModuleLogger(name: string, options: ModuleLoggerOptions): Logger {
  const { environment } = options
  return getRootLogger(environment).child({ name, environment }, { level: options.logLevel ?? 'info' })
}
```

## src/utils/serverLogger.ts

Thin bound factory for server-side modules — eliminates repeated
`{ environment: webServerEnv.ENV, logLevel: webServerEnv.LOG_LEVEL }` boilerplate.

```typescript
import { webServerEnv } from '@/env/webEnv.server'
import { createModuleLogger } from '@/utils/logger'

/** Server-side logger factory pre-bound to webServerEnv options. */
export const createServerLogger = (name: string) =>
  createModuleLogger(name, { environment: webServerEnv.ENV ?? 'development', logLevel: webServerEnv.LOG_LEVEL })
```

Usage in any server module:
```typescript
import { createServerLogger } from '@/utils/serverLogger'
const log = createServerLogger('myServerFn')
```

## instrument.env.mts

TypeScript bootstrap module compiled to ESM for production. In dev, preload
`tsx` and import `instrument.server.mts` directly. Use `.mjs` extensions on
**relative imports between instrument files** so `moduleResolution: NodeNext`
maps to the emitted `.mjs` output. Bootstrap env stays validated in one place;
deployment enum is imported from `./instrument.env.shared.mjs` (source is
`.mts`). Keep strict: invalid `NODE_ENV` values fail at
`BootstrapEnvSchema.parse(process.env)`, and Sentry uses only `SENTRY_DSN`.

```typescript
import { z } from 'zod'
import { DeploymentEnvSchema } from './instrument.env.shared.mjs'

const BootstrapEnvSchema = z.object({
  NODE_ENV: DeploymentEnvSchema.optional(),
  SENTRY_DSN: z.string().optional(),
})

export function resolveSentryBootstrapEnv() {
  const env = BootstrapEnvSchema.parse(process.env)
  return {
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV ?? 'development',
  }
}
```

## instrument.shared.mts

Receives all values pre-resolved — no `process.env` reads inside.
**Reference implementation uses `@sentry/tanstackstart-react`**; rename `initSentry` to match your vendor or wrap it inside `ObservabilityService`.

```typescript
import * as Sentry from '@sentry/tanstackstart-react'

export type InitSentryOptions = {
  serverName: string
  dsn: string | undefined
  environment: 'development' | 'staging' | 'production'
  release?: string
}

export function initSentry({ serverName, dsn, environment, release }: InitSentryOptions): void {
  if (!dsn) return
  Sentry.init({
    dsn,
    environment,
    serverName,
    ...(release ? { release } : {}),
    // Privacy-first: opt out of v11 automatic PII categories (see Key invariants #6).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
        response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      },
      httpBodies: [],
      urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
      queues: false,
    },
    tracesSampleRate: environment === 'production' ? 0.1 : 1.0,
  })
}
```

## instrument.server.mts (bootstrap entry)

```typescript
import { resolveSentryBootstrapEnv } from './instrument.env.mjs'
import { initSentry } from './instrument.shared.mjs'
import pkg from './package.json' with { type: 'json' }

const { dsn, environment } = resolveSentryBootstrapEnv()
initSentry({ serverName: 'my-app', release: pkg.version, dsn, environment })
```

**Dev** — the app `dev` script preloads `tsx` then this file via `NODE_OPTIONS` (see this template’s `package.json`).

**Production** — `tsc -p tsconfig.instrument.json` emits `.mjs` beside the Vite server bundle; `package.json` is copied into `.output/server` so the import above resolves.

App `package.json` `build` must compile the instrument modules (this template already does):
```json
"build": "vite build && tsc -p tsconfig.instrument.json && cp package.json .output/server/package.json"
```

## webEnvMiddleware (typed context via chaining)

Injects startup-validated `serverEnv` and `shellSession`. Types come from
`next({ context })` + `.middleware([webEnvMiddleware])` on consumers.

```typescript
// src/middleware/webEnv.ts
import { createMiddleware } from '@tanstack/react-start'
import { getShellSession, getWebServerEnv } from '@/env/webEnv.server'
import { authMiddleware } from '@/middleware/auth'

export const webEnvMiddleware = createMiddleware()
  .middleware([authMiddleware])
  .server(({ next }) =>
    next({
      context: {
        serverEnv: getWebServerEnv(),
        shellSession: getShellSession(),
      },
    }),
  )
```

```typescript
// src/start.ts — sole global entry
export const startInstance = createStart(() => ({
  requestMiddleware: [webEnvMiddleware],
}))
```

Handlers that need env on `context` chain the middleware:

```typescript
export const getBrowserShellSession = createServerFn({ method: 'GET' })
  .middleware([webEnvMiddleware])
  .handler(async ({ context }) => context.shellSession)

export const getAIAvailability = createServerFn({ method: 'GET' })
  .middleware([webEnvMiddleware])
  .handler(async () => ({
    available: getAIAdapterService().isConfigured(),
  }))
```

Root loader:

```typescript
loader: async () => ({
  shellSession: await getBrowserShellSession(),
})
```

## Updating call sites

**observability/getObservability.ts** — replace `process.env.SENTRY_DSN` with `getShellSession()`:

```typescript
import { getShellSession } from '@/env/webEnv.server'

export function getObservability(options: GetObservabilityOptions): ObservabilityService {
  const dsn = options.shellSession?.SENTRY_DSN ?? getShellSession().SENTRY_DSN
  // ...
}
```

**middleware/auth.ts** — replace `process.env.AUTH_HEADER_NAME` with
`webServerEnv`:

```typescript
import { webServerEnv } from '@/env/webEnv.server'
const AUTH_HEADER_NAME = webServerEnv.AUTH_HEADER_NAME ?? 'Authorization'
```

## Checklist

- [ ] `process.env` appears only in `src/env/*.ts` and one bootstrap schema parse in `instrument.env.mts`
- [ ] `createModuleLogger` / `createServerLogger` never call `process.env`
- [ ] `instrument.server.mts` uses `resolveSentryBootstrapEnv()` + `initSentry()`, and `pnpm build` emits `.output/server/instrument.*.mjs`
- [ ] `package.json` is copied next to the emitted instrument bundle so version import works
- [ ] Sentry init sets privacy-first `dataCollection` (no `sendDefaultPii: true`; no unset v11 defaults that auto-collect PII)
- [ ] `shellSession` is parsed once in `webEnv.server.ts` (public env + app from package.json)
- [ ] Middleware injects `serverEnv` and `shellSession`; consumers chain middleware for inferred `context.*` types
- [ ] Browser config uses `getBrowserShellSession` from route loaders (not `window.__ENV__`, not raw `serverEnv`)
- [ ] `SENTRY_DSN` / `LOG_LEVEL` / `ENV` documented in `.env.example`
- [ ] Architecture invariants from parent skill still hold: never return `serverEnv` from handlers; chain `webEnvMiddleware` for typed `context.*`
