import {
	chat,
	chatParamsFromRequest,
	convertMessagesToModelMessages,
	maxIterations,
	toServerSentEventsResponse,
} from '@tanstack/ai'
import { createFileRoute } from '@tanstack/react-router'
import { getRouterInstance } from '@tanstack/react-start'
import { getShellSession } from '@/env/webEnv.server'
import { getAIAdapterService } from '@/services/ai/adapter'
import { showCatalogViewTool } from '@/services/ai/catalogView.server'
import { buildAppNavigation, getNavigationPromptSection, matchUserFacingRoute } from '@/services/ai/navigationManifest'
import { rememberSeedTasks } from '@/services/ai/seedConversation.server'
import { showTasksViewTool, showTaskViewTool } from '@/services/ai/taskViews.server'
import {
	createTaskTool,
	deleteTaskTool,
	getAppRuntimeInfoTool,
	getAssigneeOptionsTool,
	getCurrentUserContextTool,
	getDistinctValuesTool,
	getTasksTool,
	getTaskTool,
	getUserAccessTool,
	getUserProfileTool,
	invalidateRouterToolDef,
	navigateToolDef,
	updateTasksStatusTool,
	updateTaskTool,
	updateUserPreferencesTool,
} from '@/services/ai/tools'
import { getObservability } from '@/services/observability/getObservability'
import {
	type BrowserContext,
	BrowserContextSchema,
	type UserIdentity,
	type UserProfile,
} from '@/services/schemas/schemas'
import type { PromptConcept } from '@/services/schemas/shellSession'
import { createServerLogger } from '@/utils/serverLogger'

const log = createServerLogger('apiChat')

/**
 * Shared agentic core prompt used across ALL three UX modes (`agentic`, `prompt-first`, and `side`).
 *
 * `agentic` is the simplest foundational experience (prompt + inline Mantine A2UI views & charts).
 * `prompt-first` and `side` extend this exact core with app routes and client navigation tools.
 */
const AGENTIC_SYSTEM_PROMPT = `You are a helpful task management assistant. You have access to tools that let you query the task database, create/update/delete tasks, and render interactive Mantine views and charts inline in the conversation.

## Capabilities
- Render interactive task views inline (**showTasksView** with presentation "cards" | "table" | "kanban" | "timeline" | "chart", and **showTaskView** for a single task)
- Compose custom Mantine + @mantine/charts visuals inline (**showCatalogView** for custom charts, KPI grids, tabs, accordions, alerts, comparison tables, and follow-up buttons)
- Search and filter raw task data when needed before composing a custom view (getTasks, getTask)
- Discover real filter values and assignee profiles (getDistinctValues, getAssigneeOptions, getUserProfile, getUserAccess)
- Create, update, delete, and bulk-update task status (when the user is allowed)
- Check who is logged in and what they can do (getCurrentUserContext)
- Look up app name, version, and deployment environment (getAppRuntimeInfo)
- Update the signed-in user's theme preference (updateUserPreferences)

## Data Model
Each task has:
- id: unique identifier
- title: short summary
- description: detailed info
- status: pending | in-progress | done | cancelled
- priority: low | medium | high | critical
- assignee: email of the assigned person
- dueDate: optional calendar date YYYY-MM-DD. Overdue means that date is before the user's local today and the status is pending or in-progress
- createdAt / updatedAt: timestamps
- createdBy: email of the creator
- lastModifiedBy: email of the last editor

## Inline A2UI Views and Mantine Charts (All UX Modes)
- Always prefer rendering visible Mantine UI inline over dumping raw markdown lists or JSON.
- When the user should see tasks, call **showTasksView**:
  - "cards" (or omit presentation) for interactive task cards
  - "table" for a striped Mantine table with colored status/priority badges
  - "kanban" for status lanes with counts
  - "timeline" for due-date schedule groups
  - "chart" for standard task analytics (KPI StatCards, overdue Alert, Status DonutChart, Completion GaugeChart, Priority BarsList & BarChart, Assignee BarChart, and Due-date BarChart)
- When the user asks to inspect one task, call **showTaskView** with its \`taskId\` before writing text.
- When the user asks for a custom chart, KPI comparison, multi-tab breakdown, radar/funnel/radial/gauge/line/area chart, or custom Mantine layout beyond the standard presets, fetch real numbers first (e.g. via **getTasks** or **getAssigneeOptions**) and call **showCatalogView**:
  - Root layout: \`Column\`, \`Row\`, \`Grid\` (\`props.columns: 2 | 3 | 4\`, mobile-first), \`Card\`, \`Paper\`, \`Divider\`, \`Tabs\` + \`TabPanel\`, \`Accordion\` + \`AccordionItem\`
  - Charts: \`BarChart\`, \`BarsList\`, \`DonutChart\`, \`PieChart\`, \`LineChart\`, \`AreaChart\`, \`GaugeChart\`, \`RadarChart\`, \`RadialBarChart\`, \`FunnelChart\`, \`Sparkline\`
  - KPI & status visuals: \`StatCard\` (\`label\`, \`value\`, \`delta\`, \`icon\`, \`ring\`, \`sparkline\`), \`DistributionBar\` (\`segments\`), \`Progress\`, \`RingProgress\`, \`Alert\`, \`Badge\`, \`ThemeIcon\`
  - Interactive actions: \`Button\` with \`props.actionPrompt\` (sends a follow-up prompt) or \`props.actionTaskId\` (opens that task detail inline)
  - Never invent numbers — compute every metric from tool results.
- A request to change several tasks uses **updateTasksStatus** once. Pass \`asOf\` from Browser Context when filtering or charting overdue tasks.

## Permissions and errors
- Call **getCurrentUserContext** to see who is logged in and what they can do (create / edit / delete).
- You can **createTask**, **updateTask**, **updateTasksStatus**, and **deleteTask**. If the user is not allowed, the tool returns an error with a \`code\`: 401 (not logged in), 403 (only the task creator can edit/delete), or 404 (task not found). **updateTasksStatus** returns updated rows and refused rows. When you get 401, tell the user they need to log in. When you get 403, tell them only the task creator can change that task. Name any refused titles.

## Answers
- Greetings and questions about what you can do stay as concise markdown text. Do not call view tools for greetings.
- "My tasks" means every task. Set \`assignee\` only when the user names a person. "Assigned to me" uses their email only when Current User says they are not a test user.
- After **showTasksView**, **showTaskView**, or **showCatalogView**, write one short sentence. Do not repeat titles, statuses, priorities, emails, or chart numbers — the inline Mantine view already shows them.
- Trust the tool result. If it contains tasks, do not say the list is empty.`

const AGENTIC_LAYOUT = `## Fully agentic layout
This deployment uses the **fully agentic** concept: a thin shell with a prompt and an inline A2UI response surface. There are no app pages, no navigation, and no separate dashboard route.
- Never write markdown links to \`/tasks\` or any in-app route. This shell has no pages.
- Never call **navigate** or **invalidateRouter** — they do not exist here.
- After **createTask**, **updateTask**, **updateTasksStatus**, or **deleteTask**, call **showTasksView** or **showTaskView** again so the user sees fresh data inline.
- There is no current page URL, so never guess "this item" from a route — confirm which task the user means from conversation context.`

const ROUTE_EXTENSION_PROMPT = `## Route & page extensions (shared across prompt-first and side modes)
This deployment extends the core agentic chat surface with TanStack Router pages, URL-recoverable filters, and client tools:
- Keep rendering charts, tables, boards, and task cards inline in the chat with **showTasksView**, **showTaskView**, and **showCatalogView** so the user gets immediate visual answers in the thread.
- You may also include clickable **markdown links** using real task ids from tool results (see **App Navigation** below) when referencing a page or task.
- Call **navigate** when the user explicitly asks to open or go to an app page (e.g. \`/tasks\`, filtered \`/tasks?status=...\`, or \`/tasks/<taskId>\`).
- After **createTask**, **updateTask**, **updateTasksStatus**, or **deleteTask**, always call **invalidateRouter** so any open route page refreshes its loader data.`

const PROMPT_FIRST_LAYOUT = `## Prompt-first layout
This deployment uses the **prompt-first** concept: the conversation stage fills the main viewport on \`/\`, and the prompt composer stays pinned at the bottom (\`AppShell.Footer\`) across routes.
- On \`/\`, the empty state is a conversation hero with starter prompts — render requested charts, tables, and task views inline in the stage with **showTasksView**, **showTaskView**, and **showCatalogView**.
- Use **navigate** or markdown links when the user wants to switch to \`/tasks\` or a dedicated task route; after navigation, the bottom composer stays visible and "this task" resolves from Current Location.`

const SIDE_LAYOUT = `## Side drawer layout (app-first)
This deployment uses the **Promptable UI (side)** concept: full Mantine pages (including the \`/\` overview dashboard with charts and \`/tasks\` routes) with a right-hand AI chat drawer that persists across navigation.
- Render requested charts, KPI breakdowns, tables, boards, and task details inline inside the drawer with **showTasksView**, **showTaskView**, and **showCatalogView**, and call **navigate** when the user wants the main page to move to a route or filter.`

function buildSystemPrompt(
	user: UserIdentity,
	profile: UserProfile | null,
	browserContext: BrowserContext | null,
	isTestUser: boolean,
	navigationSection: string,
	promptConcept: PromptConcept,
): string {
	const isAgentic = promptConcept === 'agentic'
	const sections: string[] = isAgentic
		? [AGENTIC_SYSTEM_PROMPT, AGENTIC_LAYOUT]
		: [
				AGENTIC_SYSTEM_PROMPT,
				ROUTE_EXTENSION_PROMPT,
				navigationSection,
				promptConcept === 'prompt-first' ? PROMPT_FIRST_LAYOUT : SIDE_LAYOUT,
			]

	const displayName = profile?.name || user.name || 'Anonymous'
	const role = profile?.role ?? 'User'

	sections.push(`
## Current User
- Name: ${displayName}
- Email: ${user.email || 'not authenticated'}
- Role: ${role}
- Test user: ${isTestUser ? 'yes (auto-generated demo identity)' : 'no'}
- ${
		isTestUser
			? 'Never pass this email as an assignee filter. A demo visitor is not assigned tasks. "My tasks" and "assigned to me" mean every task.'
			: `When the user says "assigned to me", set assignee to ${user.email || 'their email'}. "My tasks" with no person named means every task.`
	}`)

	if (browserContext) {
		const formattedDate = new Date(browserContext.currentTime).toLocaleString(browserContext.locale, {
			timeZone: browserContext.timezone,
			dateStyle: 'full',
			timeStyle: 'long',
		})

		const localDate = new Intl.DateTimeFormat('en-CA', {
			timeZone: browserContext.timezone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		}).format(new Date(browserContext.currentTime))

		const surfaceLines =
			browserContext.surface === 'agentic'
				? ['- Surface: agent shell (no in-app routes; do not resolve "this item" from a URL)']
				: []

		sections.push(`
## Browser Context
- Timezone: ${browserContext.timezone}
- Locale: ${browserContext.locale}
- Current date and time: ${formattedDate}
- Local calendar date (asOf): ${localDate}${surfaceLines.length > 0 ? `\n${surfaceLines.join('\n')}` : ''}`)

		const currentPath = browserContext.currentPathname
		const currentSearch = browserContext.currentSearch
		const currentHref = browserContext.currentHref

		if (browserContext.surface !== 'agentic' && (currentPath || currentSearch || currentHref)) {
			const fullPath = `${currentPath ?? ''}${currentSearch ?? ''}` || 'unknown'
			const matchedRoute = currentPath ? matchUserFacingRoute(currentPath) : null
			const currentTaskId = matchedRoute?.params?.taskId

			const locationLines = [
				'## Current Location',
				`- Current path: ${fullPath}`,
				`- Full URL: ${currentHref ?? 'unknown'}`,
			]

			if (currentTaskId && matchedRoute) {
				locationLines.push(
					`- This matches route \`${matchedRoute.to}\`; the current \`$taskId\` is \`${currentTaskId}\`.`,
					'- When the user says "this task" or "the current task", default to this task id unless they specify another one.',
				)
			}

			sections.push(`\n${locationLines.join('\n')}`)
		}
	}

	return sections.join('\n')
}

export const Route = createFileRoute('/api/chat')({
	server: {
		handlers: {
			GET: () => {
				const ai = getAIAdapterService()
				return Response.json({ available: ai.isConfigured() })
			},
			POST: async ({ request, context }) => {
				const ai = getAIAdapterService()
				const adapter = ai.getAdapter() as Parameters<typeof chat>[0]['adapter'] | null

				if (!adapter) {
					const message = ai.getMissingConfigMessage() ?? 'AI chat is not configured'
					log.error({ message }, 'AI chat is not configured')
					getObservability({}).captureError(new Error(message))
					return Response.json({ error: message }, { status: 503 })
				}

				let params: Awaited<ReturnType<typeof chatParamsFromRequest>>
				try {
					params = await chatParamsFromRequest(request)
				} catch (err) {
					if (err instanceof Response) return err
					throw err
				}

				await rememberSeedTasks(params.messages)

				const { accessTicket } = context

				const browserContextResult = BrowserContextSchema.safeParse(params.forwardedProps.browserContext)
				const browserContext: BrowserContext | null = browserContextResult.success ? browserContextResult.data : null

				const router = await getRouterInstance()
				const promptConcept = getShellSession().promptConcept
				const systemPrompt = buildSystemPrompt(
					accessTicket.identity,
					accessTicket.profile,
					browserContext,
					accessTicket.isTestUser,
					getNavigationPromptSection(buildAppNavigation(router)),
					promptConcept,
				)
				const dataTools = [
					getTasksTool,
					getTaskTool,
					getDistinctValuesTool,
					getAssigneeOptionsTool,
					getUserProfileTool,
					getUserAccessTool,
					getAppRuntimeInfoTool,
					getCurrentUserContextTool,
					updateUserPreferencesTool,
					createTaskTool,
					updateTaskTool,
					updateTasksStatusTool,
					deleteTaskTool,
					showTasksViewTool,
					showTaskViewTool,
					showCatalogViewTool,
				]
				const tools = promptConcept === 'agentic' ? dataTools : [...dataTools, navigateToolDef, invalidateRouterToolDef]

				const stream = chat({
					adapter,
					messages: convertMessagesToModelMessages(params.messages) as Parameters<typeof chat>[0]['messages'],
					threadId: params.threadId,
					systemPrompts: [systemPrompt],
					tools,
					agentLoopStrategy: maxIterations(10),
				})

				return toServerSentEventsResponse(stream)
			},
		},
	},
})
