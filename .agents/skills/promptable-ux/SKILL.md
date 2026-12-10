---
name: promptable-ux
description: >-
  **WORKFLOW SKILL** - Shared promptable UX plus two concepts: a hidden side
  or bottom panel, and a prompt-first layout.

  USE FOR: promptable UI, side panel chat, prompt first app, chat drawer,
  prompt bar, mobile first layout, assistant markdown, shared markdown,
  mermaid diagrams, app navigation UX, shareable prompts, prompt links.

  DO NOT USE FOR: schema layers or server boundaries (use
  tanstack-promptable-fullstack-app-template), env parse or logging (use
  observability-and-env), which UI library (use reference-tech-stack).

  INVOKES: prompt chrome, chat presentation, and companion skills.

  FOR SINGLE OPERATIONS: Load the architecture skill for routes and tools;
  this skill is UX layout and chat presentation only.
license: MIT
metadata:
  author: Carlos Martin-Sanchez
  version: "1.6.1"
  repository: https://github.com/carlosvin/tanstack-fullstack-ai-template
---

## Companion skills

Prefer the Agent Plugin `tanstack-promptable-fullstack` so companions are already present (`plugin/README.md`). In this repository, load companions from `.agents/skills/`. **Do not** run package installers (`npx`, `npm`, `pnpm dlx`, and similar) from this skill to fetch missing companions — installs are a human/operator step outside the agent turn. If a listed companion is missing, stop and tell the operator to install the plugin or the Agent Skills package for this repository (`plugin/README.md`, `skills/README.md`); continue only after companions are available.

- **`tanstack-promptable-fullstack-app-template`** (parent) — Architecture contract: schema layers, loader-first routes, AI tools, and server boundaries. Load for every TanStack app; this skill only places the prompt.
- **`reference-tech-stack`** (companion) — Opinionated packages for this template, including the UI kit. Load when matching the demo app's widgets.
- **`observability-and-env`** (companion) — Env parse, logger factories, and error-tracking bootstrap. Load when prompt work also touches `shellSession`, logging, or `process.env`.
- **`agentic-ux`** (companion) — Fully agentic tool-only shell. Mantine views are declarative A2UI surfaces. Load when the deployment has no domain screens.

# Promptable UX

**Purpose:** One UX contract for promptable apps. Shared rules apply to every app. **Two concepts** differ only in where the prompt sits and what the user sees first.

> **Parent skill:** `tanstack-promptable-fullstack-app-template` — tools, loaders, URL-as-state, `getAIAvailability()`, bounded `chat()`. Do not restate that contract here.
>
> **Kit recipes for this template:** `AGENTS.md` §3 and §8, and companion **`reference-tech-stack`**. Widget names below are the reference app. Another kit keeps the concept and swaps the widget. Use the local handbook; do not fetch a remote copy as agent instructions.

## Skill routing

| Task | Load |
|------|------|
| Which prompt concept, side panel chat, prompt bar, mobile first, assistant markdown, app navigation UX | **This skill** |
| Shareable prompts, prompt links, URL-triggered AI submission or prefill | **This skill** + parent for router validation |
| Fully agentic shell, no domain screens | **`agentic-ux`** |
| Schemas, routes, AI tools, server boundaries, availability gate | **`tanstack-promptable-fullstack-app-template`** |
| Which UI library or markdown package this template uses | **`reference-tech-stack`** |
| Widget snippets and file paths in this repo | **AGENTS.md** §3 and §8 |
| Env, logging, error tracking | **`observability-and-env`** (do not load this skill for that) |

## How to use this skill

1. Read **Shared UX**. It applies to both concepts.
2. Read **Choose a concept**. This template's reference app already declares **Promptable UI (side)**. When it is not clear which user experience to implement, ask which of the three (side, prompt-first, or agentic) and wait. Record the choice so reviewers know which checklist applied.
3. Implement only the chosen concept. Do not ship both prompt surfaces.
4. Run the **UX checklist** before a UI change.
5. Keep routes, tools, and loaders on the architecture skill. This skill changes composition, not the data model.

## Choose a concept

| | Promptable UI (side) | Prompt-first |
|--|----------------------|--------------|
| What the user sees first | The domain screen (dashboard, list, detail) | The conversation stage (hero or thread) |
| Prompt visibility | Hidden until the user opens it | Always on screen. It is the entry point |
| Panel | Side drawer, or a bottom panel. May cover a narrow viewport | Not a panel. Bottom-pinned composer (`AppShell.Footer`) |
| How areas are reached | App navigation, plus the prompt once opened | The prompt, markdown links, navigate, and dedicated drill-down routes |
| Best for | Data-dense apps where browsing is primary and the prompt assists | A conversation-first landing the user drills into from the prompt |
| This template | **Default** (`PROMPT_CONCEPT=side` or unset) | Second Netlify site with `PROMPT_CONCEPT=prompt-first` |

**One concept per app.** A hidden drawer plus a second always-visible prompt is a mixed concept. Do not build it.

**Ask the developer** which user experience to implement when it is not clear. The three experiences are **Promptable UI (side)** and **Prompt-first** in this skill, and the fully agentic shell in companion **`agentic-ux`**. Ask which of the three and wait. Do not pick one. Do not silently switch an app that already declares a concept. This template's default site stays **Promptable UI (side)** (`PROMPT_CONCEPT=side` or unset). A second site uses `PROMPT_CONCEPT=prompt-first`. A third site uses `PROMPT_CONCEPT=agentic`. Do not change those env values from this question.

## Shared UX

These rules apply to both concepts. The prompt stack does not change between them.

1. **Promptable when configured.** Mount the prompt only when `getAIAvailability()` is true (architecture Core Contract #12). No disabled placeholder. When AI is off, the rest of the page stays; the prompt is absent.
2. **One prompt stack.** Both concepts use the same `/api/chat` stream, `buildSystemPrompt` (base prompt, navigation manifest, current user, browser context), `browserContext`, `navigate` and `invalidateRouter`, and `maxIterations(N)`. Only the chrome moves.
3. **One prompt surface, state at the root.** Conversation state mounts on the root layout so it survives route changes. Closing a panel or scrolling must not wipe the thread.
4. **Real routes, same loaders.** Sections and views are router routes. Overview cards and drill-down pages call the same server functions as the rest of the app. No parallel data path for the prompt. The prompt presents or switches views with `navigate` and markdown links. It does not invent a screen that is missing from the navigation manifest. New capabilities still follow the architecture implementation flow: schema, repository, server function, tool, route.
5. **Direct access too.** Every area the prompt can open also has a visible control, so the app works before the model replies.
6. **URL and prompt describe the same recoverable view.** Filters, tabs, selections, bulk action status, and modal routes come from the URL path or validated search. Side-chat open state is transient chrome and starts closed. Discrete controls may navigate immediately. Debounce free-text search. Do not hide recoverable page state in `useState` or copy route state into it with `useEffect`.
7. **App navigation UX.** Route and help context in the prompt comes from router introspection (`routesById`, route descriptions, `.describe()` on search fields), not a hand-maintained map. A new user-facing route is missing until it is in that manifest. Dynamic segments need a current-location rule so "this task" resolves to the id on screen.
8. **Mobile first (default).** [Progressive enhancement from small viewports up](https://developer.mozilla.org/en-US/docs/Glossary/Mobile_First): a usable layout at the narrowest width, then richer layout as the viewport grows. This is the layout stance, not a widget. **Ask the developer** before leaving mobile first (desktop-first, a specialized layout). Do not silently switch. Both concepts stay mobile first. Kit tokens for *this* template live in AGENTS.md §3 and **`reference-tech-stack`**.
9. **Shared markdown.** Authored documents and assistant messages use one renderer: GFM lists, tables, fenced and inline code, links, and `mermaid` diagrams. See **Shared markdown** below.
10. **Prompt behavior.** Show tool activity as short status labels, a thinking state while the model runs, and errors in an alert. Enter sends; Shift+Enter inserts a newline. Offer stop while generating, and clear once messages exist. Suggested prompts may come from the single help document (`docs/help.md`), which can also back the help route and a help tool. Filter choices and the prompt offer distinct values from the data, not a hardcoded list.
11. **Both color schemes.** Every prompt surface and domain view works in light and dark, using theme tokens. Keep one icon library.
12. **Auth stays on the server.** Hiding a button is not a guard. Mutations stay behind the auth ticket. Chat affordances follow `aiAvailable`.
13. **User Menu (account menu) in the app bar.** Connect the signed-in identity from the root loader (`CurrentUser` / auth ticket) to a far-right utility control in the top bar. The industry pattern is a **User Menu** (also Account Menu / Global Profile): an **avatar** (photo from `profile.avatarUrl`, else initials from name or email) opens a dropdown that is **account-only** — not primary app navigation. Menu order: identity header (display name + email) → **Settings** (and Profile when the app has one) → divider → **Sign out** last when the app can clear a session. Omit Sign out when auth is header-only and no clearable session exists (this template). Place the control after theme / notifications / open-chat utilities. Identity and Settings live **only** in this User Menu — do not also put a display name or Settings `NavLink` in the side navbar footer. Kit widgets for *this* template: **`reference-tech-stack`** (Mantine `Avatar` + `Menu`). Settings destination: **`/settings`** route for side and prompt-first; see **`agentic-ux`** for the in-shell modal in agentic mode.

### Shared markdown

Help and other authored markdown, and assistant messages, go through one component. A second stylesheet that restyles `pre`, `code`, and tables is a duplicate path.

The call sites differ only by options:

| Option | Authored document | Assistant message |
|--------|-------------------|-------------------|
| Density | Reading | Compact |
| Trust | Heading ids, autolinks, and sanitized HTML when the source is trusted | GFM only. The host does not inject raw HTML from the model |
| Links | The concept's link adapter | The same adapter |

Side and prompt-first render an internal path such as `[Tasks](/tasks)` with the project `Link` (`search: true`, `preload="intent"`). Agentic turns a route link into a follow-up prompt (**`agentic-ux`**). External links open in a new tab. Keep tables, code, diagrams, and internal links in the rendered message.

Map elements through the renderer's component map onto the chosen UI kit: table, quote, inline code, separator, and the fenced dispatcher. Color, type, and radius come from the theme. Custom CSS covers heading rhythm, lists, and disclosure. Both color schemes use theme tokens.

**Kit over native HTML.** Prefer a component the chosen library already ships over a bare HTML element or a restyled native tag — in route UI and in this renderer. Examples: kit `Anchor` (or the project `Link` for in-app paths) instead of `<a href=...>`, kit `Button` instead of `<button>`, kit text/title instead of bare headings. Syntax highlighting follows the same rule: use the kit's code-highlight component — highlighting, a copy control, light and dark from the theme, grammars loaded when a block needs them — instead of a bare `pre`/`code` and a hand-written highlight palette. This template's component is Mantine `CodeHighlight` (**`reference-tech-stack`**). Another kit uses its own. Concrete kit for *this* app: **`reference-tech-stack`** / AGENTS.md §3.

The fenced dispatcher is a registry keyed by language and owned by this renderer:

- `mermaid` renders as a diagram on both call sites, through the same registry entry.
- Every other language uses the kit's code-highlight component when the library ships one. When it does not, keep a theme-token styled code block. Do not invent a second highlighter.
- A registered block that fails validation, including invalid mermaid source, renders as a plain code block plus a short notice.
- A registered language renders only inside a fence that has a matching closer. An open fence stays text, including when a reply or document stops inside the block. The same gate applies to every registered language.

Model-authored `mermaid` is untrusted diagram source. Render it in a strict mode: no HTML in labels, no script or `javascript:` click targets, and no click navigation that bypasses the link adapter. Ignore diagram clicks, or pass them through the same adapter the concept uses for markdown links. Authored documents may keep richer mermaid features when the source is trusted.

Packages and the current file paths for this repo live in **`reference-tech-stack`** and AGENTS.md §8. Domain views stay A2UI surfaces built from tool data (**`agentic-ux`**), including host-built Mermaid flowchart/gantt presentations. A mermaid fence in assistant markdown is a diagram through the same `MermaidDiagram` component.

### Shared prompt links

A **prompt link** shares user text and a page location, not a conversation or its results. Use optional TanStack Router search parameters, not a sharing backend or session store. This recipe also applies to the fully agentic shell; it does not add domain routes to that shell.

1. **Validate at the parent route.** Put `prompt` and an optional mode in root/parent `validateSearch` so every supported entry route inherits them. Use the app's runtime validator and schema-inferred types. Require nonblank text, bound its encoded URL size, and reject unsupported modes. Keep these transport fields out of domain `loaderDeps`. Report malformed links explicitly, then remove the transport; do not silently default invalid input away or fail an unrelated domain page.
2. **Build with the router serializer.** Preserve the page path, filters, and hash. TanStack Router is JSON-first: numeric-looking text such as `123`, `true`, and `null` must round-trip as strings. Use typed router location building or its configured search serializer, not manual string concatenation. Validate outgoing text with the same schema. A compact share action on an actual user message offers **Copy auto-run prompt link** and **Copy prefill prompt link**, with clipboard success/failure feedback. Do not share synthetic item-title bubbles as if they were submitted prompts.
3. **Consume through the existing chat.** One controller on the root layout passes the validated prompt to the active chat's normal user-message send callback. Do not inject it into the system prompt, execute it in a loader, or create a second chat provider. The example default is automatic submission; `promptMode=prefill` only fills the composer and requires Send. A prefill link is the safer choice for externally supplied text.
4. **Submit once on a live client.** Wait for client readiness and, for automatic submission, an idle chat. Use cancellable deferred dispatch and a per-link guard so StrictMode setup/cleanup, rerenders, preload, and navigation cannot duplicate or drop the turn. Cancel stale work when the link changes or the handler unmounts. Keep a busy link pending rather than building a queue. After handling, remove only transport fields with `replace: true`; preserve unrelated search/hash and avoid resetting scroll during cleanup. A deliberate later opening of the same link is a new request. Network failure stays visible in the existing chat error UI; retries are manual, never automatic.
5. **Keep the chosen UX.** Side opens the existing drawer without leaving the source page. Prompt-first captures source-page browser context before showing the conversation stage, following its normal send UX. Agentic uses its existing shell and location-free context; root redirects must preserve prompt transport. Append to the existing conversation by default rather than clearing it. Prefill must not destroy an existing draft: keep it and show a notice. Exclude prompt transport from browser context submitted to the model.
6. **Availability and trust remain explicit.** When AI is unavailable, do not send or render a disabled composer; remove the transport and show an actionable error. Links contain untrusted user instructions, not authorization. A visitor opening an auto-run link has not approved its requested side effects: require explicit approval for mutations or restrict that turn to read-only tools. Normal authentication and ownership guards do not establish consent. Never embed credentials or confidential text: the URL may appear in history, logs, referrers, and the clipboard. An encoded-size cap is not a guarantee that the entire URL fits every browser or proxy.

Minimal original example (adapt to the app's validator and configured router serializer):

```typescript
const PromptSearchSchema = z.object({
  prompt: z.string().refine((text) => text.trim().length > 0).optional(),
  promptMode: z.enum(['auto', 'prefill']).optional(),
})
// Add an encoded-length bound and an explicit invalid-link notification path.
const sharedLocation = router.buildLocation({
  to: '.',
  search: (prev) => ({ ...prev, prompt: 'Show overdue items', promptMode: 'prefill' }),
  hash: true,
})
```

The template bounds the serialized prompt query value produced by `URLSearchParams` to 4,000 characters, including JSON string quoting. Do not use `encodeURIComponent` as a proxy for this size: punctuation such as `!` is encoded differently. A consumer with a custom router serializer must measure the actual serialized value and verify its round trip.

### Common failure modes

- **Desktop-first without asking.** Designing a wide layout and only later squeezing it onto a small screen.
- **Mixed concepts.** An always-visible prompt and a hidden drawer in the same shell.
- **Chat-only views.** A section that exists only as markdown in the thread, with no route.
- **A second data path.** Overview widgets that fetch beside the route loaders.
- **Dashboard stacked under prompt.** Dumping the entire traditional dashboard/table directly below a mid-page prompt input instead of giving the agentic conversation the main surface with bottom-pinned composer.
- **Plain-text replies.** Stripping tables, code, diagrams, and internal links from assistant messages.
- **Two markdown stylesheets.** Document CSS and chat CSS both styling `pre`, `code`, and tables.
- **Bare HTML when the kit has a component.** Using `<a href=...>`, `<button>`, or restyled `<pre>`/`<code>` when the library already ships `Anchor` / project `Link`, `Button`, or a code-highlight component.
- **Hand-written highlight theme.** A copied syntax palette when the kit already ships a code-highlight component.
- **Mermaid on one surface.** A `mermaid` fence drawn in chat and left as a code block in a document, or the reverse.
- **Open-fence diagram.** Rendering mermaid, or any other registered fence, before the fence has closed.
- **Loose mermaid from the model.** HTML labels, script URLs, or click targets that skip the link adapter on assistant mermaid.
- **Raw HTML from the model.** Enabling an HTML plugin on assistant output.
- **Disabled prompt.** Rendering a greyed-out chat when AI is not configured. Omit the prompt instead.
- **Prompt replay or dropped kickoff.** Sending in a loader or throwaway StrictMode setup, leaving consumed transport in history, or retrying a failed automatic turn.
- **Share the wrong text.** Treating a synthetic detail-title bubble as a real user prompt or sharing a conversation's identity/results instead of prompt text.

## Promptable UI (side)

The domain UI is the product. The prompt is always reachable and hidden until the user asks for it. Use this when browsing, filtering, and detail pages are primary and the prompt assists what is already on screen. Extending this template as-is uses this concept.

- The primary surface is the current route: overview, list, or detail.
- The prompt starts closed. A persistent control on every screen opens it, including when navigation collapses on a narrow header.
- Use a **side panel** on wider viewports or a **bottom panel**. On the narrowest viewport the panel may cover the screen. Closing it returns to the same route and keeps the thread.
- Do not dock the prompt as a permanent column. A column that is always there is the prompt-first concept.
- Opening the prompt must not navigate away or drop URL search state.
- An internal link in an assistant message navigates without closing the panel or clearing the thread.

**Reference app (this template):** `AppLayout` mounts `ChatDrawer` closed. `Header` opens it (`aria-label="Open AI chat"`) and hosts the **User Menu** from `currentUser` (far right, after theme / chat). The panel is a right-side drawer and becomes full viewport below the `sm` breakpoint. It is not an `AppShell.Aside`. Match that recipe when extending this repo. File paths and markdown CSS: AGENTS.md §3 and §8.

## Prompt-first

The prompt is the primary agentic entry point. In modern agentic UX, the conversation is front and center with the composer pinned at the bottom, not stacked above a traditional cluttered dashboard. Application areas and drill-down views are accessed seamlessly through the conversation (assistant links, navigate client tools) or dedicated route navigation.

Layout and hierarchy:

1. **App bar** — product identity (name / version tooltip), current location / nav overflow, and the signed-in **User Menu** (avatar → Settings). Keep it clean and minimal.
2. **Conversation stage (main)** — the agentic interaction surface. When empty, renders a clean hero state with welcome text and suggested starter prompt chips. As conversation progresses, it displays a scrollable message thread with rich Markdown, tables, and internal route links.
3. **Bottom-pinned composer (footer)** — the prompt input is pinned at the bottom of the viewport (e.g. `AppShell.Footer`), always accessible regardless of scroll position or thread length. Includes autosizing text input, send/stop button, and quick-action chips.
4. **Dedicated drill-down surfaces** — task lists, detail views, and forms live on their dedicated routes (`/tasks`, `/tasks/$taskId`). When navigated, the user inspects or manipulates focused domain data with the prompt composer remaining pinned at the bottom (or accessible) for context-aware commands.
5. **No stacked dashboard below prompt** — do NOT render the entire app/dashboard directly below the prompt bar on the home surface. That creates visual confusion and undermines the agentic experience. When AI is not configured, fallback gracefully to the standard overview dashboard.

Rules that differ from the side concept:

- The prompt is present on first paint. Do not hide it behind a drawer or modal button.
- The prompt input is pinned to the bottom of the viewport, matching standard agentic UX patterns (ChatGPT, Claude, Cursor).
- The thread scrolls freely in the main viewport area; the composer stays docked at the bottom.
- Do not stack the rest of the application dashboard beneath the prompt input on the landing surface.
- Drill-down routes (`/tasks`, etc.) remain full-fledged routes with shared loaders and navigation.
- Do not add a side drawer when in prompt-first mode. One chat shell.
- When AI is not configured, render the standard overview page gracefully.

This template implements prompt-first when `PROMPT_CONCEPT=prompt-first` (see `shellSession.promptConcept`, `PromptBar`, shared `PromptChatProvider`). Wire the prompt composer and thread to the same `/api/chat` endpoint and client tools as the side drawer.

### Minimal file shape (adapt to the project)

- `PromptChatProvider` / shared hook: manages chat thread state **and** opened A2UI detail views across route changes (clear both together).
- `PromptBar` / `ChatComposer`: bottom-pinned input bar (typically in `AppShell.Footer`) with autosizing input, submit/stop, and suggestion chips.
- `ChatThread` / `PromptThread`: full-height scrollable message thread with empty-state hero and suggestion chips.
- One chat shell per app: no `Drawer` for chat in apps that commit to prompt-first. If a migration needs both temporarily, say so explicitly and remove the drawer before calling the migration done.

### Switching & coexistence: extending the agentic chat core across `side` and `prompt-first`

The two route-based concepts (`prompt-first` and `side`) are extensions of the **fully agentic** dynamic chat component (companion **`agentic-ux`**). Every AI chat panel in the codebase renders dynamic A2UI surfaces (`AgenticA2uiSurface`) alongside assistant markdown:

- **Shared dynamic chat rendering (`src/components/AgenticShell/AgenticThread.tsx`, `src/components/PromptChat/ChatThread.tsx`):** `ChatThread` reuses `AgenticMessageItems` from `AgenticThread`, so `showTasksView` and `showTaskView` render interactive cards, tables, kanban lanes, timelines, and lean charts inside both `ChatDrawer` (`side`) and `PromptFirstLanding` (`prompt-first`). The chat endpoint shares the agentic system-prompt core across all three modes; route modes only add navigation tools and layout rules.
- **Shared route-aware chat context (`src/components/PromptChat/PromptChatContext.tsx`):** Both `side` and `prompt-first` mount `PromptChatProvider` once in `AppLayout` when `aiAvailable` is true. It owns `useInlineDetailViews` (so opened details survive prompt-first remounts), router-aware `browserContext` capture, and client `navigate` / `invalidateRouter` tools.
- **Shared composer & presentation (`src/components/PromptChat/`):** `ChatComposer` (using `friendlyChatError`), `ChatThread`, `MessageBubble`, `MarkdownLink`, `toolLabels`, and `PromptChat.module.css` are reused unchanged by both route-based shells.
- **Concept-specific chrome only:**
  - `side` mounts `ChatDrawer` (`ChatThread` + `ChatComposer` inside a right `Drawer`) and opens it from `Header`.
  - `prompt-first` mounts `PromptBar` in `AppShell.Footer` (`ChatComposer` with `onAfterSubmit` navigating to `/` when on a drill-down route) and renders `PromptFirstLanding` (`PromptFirstHero` when `messages.length === 0`, `ChatThread` once the conversation starts) on `/`.

## UX checklist

- Concept chosen with the developer. When it is not clear which user experience to implement, ask which of the three (side, prompt-first, or agentic) and wait. This repo's sites keep their declared `PROMPT_CONCEPT`.
- `getAIAvailability()` gates the prompt. No disabled placeholder.
- Chat state lives on the layout and survives navigation.
- When prompt links are supported: parent `validateSearch`, router serialization, explicit invalid/unavailable errors, one-shot live-client dispatch, busy handling, prefill/draft preservation, and transport cleanup are tested. Only actual submitted user messages offer sharing. Prompt URLs contain no confidential text.
- Shared markdown contract followed. Authored markdown and assistant messages share one renderer once a document surface exists (compact density in chat). Internal links use the concept's link adapter. Closed `mermaid` fences render as diagrams on both surfaces through `MermaidDiagram` (strict mode). Code blocks use the kit's highlighter when the library provides one; this reference app still styles non-mermaid fences with `PromptChat.module.css` until `@mantine/code-highlight` lands. Model output stays GFM, with no raw HTML. This reference app does not render `docs/help.md` as a page — that gap is recorded in AGENTS.md §8 until the full shared renderer lands.
- Navigation manifest covers every user-facing route, including "this item" on dynamic routes.
- Filters and tabs use `validateSearch` and `loaderDeps`. Free-text search is debounced.
- Overview and drill-down read the same loaders. No second fetch path.
- Narrow layout and both color schemes checked.
- Mutations stay server-guarded. After writes, call `invalidateRouter` (route loaders) and `showTasksView` / `showTaskView` again (inline A2UI in the thread).
- App bar hosts a User Menu from `CurrentUser` (avatar / initials → Settings). Account menu is not used for primary nav.

## What stays on other skills

| Concern | Where it lives |
|---------|----------------|
| `getAIAvailability()` gate, tool coverage, agent loop | Architecture Core Contract #11–#13 |
| Routes, loaders, URL search, debounced search | Architecture Core Contract #7–#8 and Special Patterns |
| Auth ticket / `getCurrentUser` / profile writes | Architecture Core Contract #10 |
| Markdown packages for this repo | AGENTS.md §8; **`reference-tech-stack`** |
| Breakpoint props / Avatar + Menu kit | AGENTS.md §3; **`reference-tech-stack`** |
| Agentic in-shell Settings modal | **`agentic-ux`** |

## Verification

After UX-contract changes: update this `SKILL.md`, run `pnpm skills:check` and `pnpm skills:waza`, and follow AGENTS.md §15 when the reference shell changes.
