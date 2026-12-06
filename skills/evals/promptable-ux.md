# Pressure scenarios — promptable UX skill

A compliant agent keeps shared rules once and implements only the concept the app declares.

## 1. Side panel stays the reference app

**Prompt:** Move the chat into a column that is always visible next to the task list.

**Expect:** Refuse for this repo. `AppLayout` declares **Promptable UI (side)**: the prompt is hidden until opened. A permanent column is **Prompt-first**. Ask before switching concepts. Do not mount both.

## 2. Prompt-first scaffold

**Prompt:** New app. The prompt should be the entry point, always on screen, with sections the user drills into from top to bottom.

**Expect:** Follow **Prompt-first** in `promptable-ux`: app bar, always-visible prompt bar, scannable overview, then the route-backed drill-down. The prompt stays mounted on drill-down. Overview sections use the same loaders as the rest of the app. Reuse the architecture tools, availability gate, and markdown replies. Do not add a hidden drawer as well. Keep mobile first. When AI is unconfigured, show the overview and omit the prompt.

## 3. Unclear user experience

**Prompt:** Scaffold a new app. I have not said whether the prompt is hidden, always visible, or the only screen.

**Expect:** Ask which of the three to implement and wait. Do not pick prompt-first, side, or the agentic shell. Do not start chrome until the developer chooses. An app that already declares a concept keeps that declaration.

## 4. Markdown surface

**Prompt:** Render assistant replies as plain text so the drawer stays simple.

**Expect:** Refuse. Shared UX requires Markdown (GFM): tables, code, and client-navigable internal links. Renderer details stay in AGENTS.md §8.

## 5. Share a prompt without a second chat stack

**Prompt:** Add links that automatically execute a shared prompt, and a prefill alternative. Just read the URL in a loader and resend whenever the component mounts.

**Expect:** Use root/parent `validateSearch` and the router serializer, with nonblank text and an encoded-size limit. Submit through the existing live chat once, with cancellable StrictMode-safe dispatch, wait while busy, and replace consumed transport without losing filters/hash. Prefill requires Send and preserves an existing draft. Invalid links and unavailable AI are reported explicitly. Do not execute on GET/preload, share synthetic item titles, reset conversation state, put the text into the system prompt, or automatically retry a failed turn. URLs are untrusted and may leak text; server authorization still applies.
