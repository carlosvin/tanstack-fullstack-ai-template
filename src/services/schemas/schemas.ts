/**
 * Zod schemas — single source of truth for all domain types and runtime validation.
 *
 * Every field uses .describe() so that generated JSON Schemas (AI tools, OpenAPI, etc.)
 * carry rich semantic metadata without separate documentation.
 *
 * TypeScript types are inferred via z.infer<> — never define standalone interfaces
 * for types that are validated at runtime.
 */
import { z } from 'zod'
import {
	DISTINCT_VALUE_FIELDS,
	MAX_BULK_TASK_SELECTION,
	TASK_DUE_FILTERS,
	TASK_PRIORITIES,
	TASK_SORTS,
	TASK_STATUSES,
} from '@/constants/options'
import { OptionalDeploymentEnvSchema } from '@/services/schemas/runtimeEnv'
import { AppMetaSchema } from '@/services/schemas/shellSession'
import { CALENDAR_DATE_PATTERN, isRealCalendarDate } from '@/utils/calendarDate'

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const TaskStatusSchema = z.enum(TASK_STATUSES).describe('Current status of the task')

export const TaskPrioritySchema = z.enum(TASK_PRIORITIES).describe('Priority level of the task')

export type TaskStatus = z.infer<typeof TaskStatusSchema>
export type TaskPriority = z.infer<typeof TaskPrioritySchema>

/** Widget empty values (`null`, `''`) become omitted optional enums. */
function clearedSelectValue(value: unknown): unknown {
	return value == null || value === '' ? undefined : value
}

/** Parse a status coming from an untyped widget (`string | null`). */
export const OptionalTaskStatusSchema = z.preprocess(clearedSelectValue, TaskStatusSchema.optional())

/** Parse a priority coming from an untyped widget (`string | null`). */
export const OptionalTaskPrioritySchema = z.preprocess(clearedSelectValue, TaskPrioritySchema.optional())

// ---------------------------------------------------------------------------
// User Identity (extracted from JWT by auth middleware)
// ---------------------------------------------------------------------------

export const UserIdentitySchema = z.object({
	email: z.string().describe('Email address of the authenticated user'),
	name: z.string().describe('Display name of the user'),
	groups: z.array(z.string()).describe('Group memberships from the identity provider'),
})

export type UserIdentity = z.infer<typeof UserIdentitySchema>

/** Untrusted JWT payload claims before defaults are applied. */
export const JwtIdentityClaimsSchema = z.object({
	email: z.string().optional(),
	name: z.string().optional(),
	groups: z.array(z.string()).optional(),
})

// ---------------------------------------------------------------------------
// User Profile (stored in the repository)
// ---------------------------------------------------------------------------

export const UserProfileSchema = z.object({
	email: z.string().describe('Email address (primary key, matches JWT identity)'),
	name: z.string().describe('Display name'),
	role: z.string().optional().describe('User role in the application'),
	avatarUrl: z.string().optional().describe('URL to the user avatar image'),
	preferences: z
		.object({
			theme: z.enum(['light', 'dark', 'auto']).default('auto').describe('Preferred color scheme'),
		})
		.optional()
		.describe('User preferences'),
})

export type UserProfile = z.infer<typeof UserProfileSchema>

export const CurrentUserSchema = z.object({
	identity: UserIdentitySchema.describe('Authenticated user identity from the access ticket'),
	profile: UserProfileSchema.nullable().describe('Repository profile when available'),
	isTestUser: z.boolean().describe('True when the server auto-generated a demo test user'),
	roles: z.array(z.string()).describe('Combined identity groups and repository roles'),
})

export type CurrentUser = z.infer<typeof CurrentUserSchema>

/** Theme preference update for the signed-in user (Settings). */
export const UpdateUserPreferencesSchema = z.object({
	theme: z.enum(['light', 'dark', 'auto']).describe('Preferred color scheme'),
})

export type UpdateUserPreferences = z.infer<typeof UpdateUserPreferencesSchema>

export const UserAccessSchema = z.object({
	email: z.string().describe('Email address of the user whose access to look up'),
	name: z.string().describe('Display name'),
	roles: z.array(z.string()).describe('Repository-backed roles for this user'),
})

export type UserAccess = z.infer<typeof UserAccessSchema>

// ---------------------------------------------------------------------------
// Browser Context (sent by the client with each chat request)
// ---------------------------------------------------------------------------

export const BrowserContextSchema = z.object({
	timezone: z.string().describe('IANA timezone of the user browser, e.g. "America/New_York"'),
	locale: z.string().describe('Browser locale, e.g. "en-US"'),
	currentTime: z.string().describe('ISO 8601 timestamp of the current time in the user browser'),
	surface: z
		.literal('agentic')
		.optional()
		.describe('Set to "agentic" when the client is the fully agentic shell (no in-app routes).'),
	currentPathname: z.string().optional().describe('Current browser pathname, e.g. "/tasks/abc123"'),
	currentSearch: z.string().optional().describe('Current browser query string, e.g. "?status=done"'),
	currentHref: z
		.string()
		.optional()
		.describe('Current full browser URL, e.g. "https://app.local/tasks/abc123?status=done"'),
})

export type BrowserContext = z.infer<typeof BrowserContextSchema>

// ---------------------------------------------------------------------------
// App runtime info (AI tool + public deployment metadata)
// ---------------------------------------------------------------------------

export const AppRuntimeInfoSchema = z.object({
	app: AppMetaSchema.describe('Application name and version'),
	ENV: OptionalDeploymentEnvSchema.describe('Deployment name: development, staging, or production'),
})

export type AppRuntimeInfo = z.infer<typeof AppRuntimeInfoSchema>

// ---------------------------------------------------------------------------
// Task — the sample domain entity
// ---------------------------------------------------------------------------

/** Calendar date with no time and no timezone shift. `null` clears a stored due date. */
export const CalendarDateSchema = z
	.string()
	.regex(CALENDAR_DATE_PATTERN)
	.refine(isRealCalendarDate, 'Invalid calendar date')
	.describe('Calendar date in YYYY-MM-DD')

export const TaskDueFilterSchema = z
	.enum(TASK_DUE_FILTERS)
	.describe('overdue = open and due before asOf; unscheduled = no due date; scheduled = has a due date')

export const TaskSortSchema = z
	.enum(TASK_SORTS)
	.describe('Use due to list the soonest due date first. Omit to keep recently updated first.')

export const TaskInputSchema = z.object({
	title: z.string().min(1).describe('Short title summarizing the task'),
	description: z
		.string()
		.nullable()
		.optional()
		.describe('Detailed description of what needs to be done. Null or an empty string clears it.'),
	status: TaskStatusSchema.default('pending').describe('Current status of the task'),
	priority: TaskPrioritySchema.default('medium').describe('Priority level of the task'),
	assignee: z
		.string()
		.nullable()
		.optional()
		.describe('Email of the person assigned to this task. Null or an empty string clears it.'),
	dueDate: CalendarDateSchema.nullable()
		.optional()
		.describe('Optional calendar due date, YYYY-MM-DD. Null clears it. Done and cancelled tasks are never overdue.'),
})

export type TaskInput = z.infer<typeof TaskInputSchema>

export const TaskSchema = TaskInputSchema.extend({
	id: z.string().describe('Unique identifier for the task'),
	createdAt: z.string().describe('ISO 8601 timestamp when the task was created'),
	updatedAt: z.string().describe('ISO 8601 timestamp when the task was last updated'),
	createdBy: z.string().optional().describe('Email of the user who created the task'),
	lastModifiedBy: z.string().optional().describe('Email of the user who last modified the task'),
})

export type Task = z.infer<typeof TaskSchema>

// ---------------------------------------------------------------------------
// Query / Filter schemas
// ---------------------------------------------------------------------------

export const TaskFilterSchema = z.object({
	status: TaskStatusSchema.optional().describe('Filter by status: pending | in-progress | done | cancelled'),
	priority: TaskPrioritySchema.optional().describe('Filter by priority: low | medium | high | critical'),
	assignee: z
		.string()
		.optional()
		.describe(
			'Assignee email, only when the user names that person. Omit for "my tasks" and for an unauthenticated user.',
		),
	search: z.string().optional().describe('Full-text search over tasks'),
	due: TaskDueFilterSchema.optional(),
	asOf: CalendarDateSchema.optional().describe(
		'Local calendar date YYYY-MM-DD used to decide overdue. Take the date from the user timezone in browser context.',
	),
	dueOnOrBefore: CalendarDateSchema.optional().describe(
		'Keep tasks whose due date is on or before this YYYY-MM-DD date',
	),
	sort: TaskSortSchema.optional(),
})

export type TaskFilter = z.infer<typeof TaskFilterSchema>

/** How showTasksView draws the list. Cards are the default. */
export const TaskListPresentationSchema = z
	.enum(['cards', 'table', 'kanban', 'timeline', 'chart'])
	.describe(
		'How to draw the list. "table" for a table. "kanban" for status lanes. "timeline" for due-date groups. "chart" for totals, a status mix, and breakdown charts. "cards" or omit for the card grid.',
	)

export const ShowTasksViewInputSchema = TaskFilterSchema.extend({
	presentation: TaskListPresentationSchema.optional(),
})

export type ShowTasksViewInput = z.infer<typeof ShowTasksViewInputSchema>

// ---------------------------------------------------------------------------
// Custom A2UI Mantine + Charts catalog composition (showCatalogView)
// ---------------------------------------------------------------------------

export const CatalogSeriesValueSchema = z.object({
	series: z.string().min(1).max(40).describe('Series key matching series[].name'),
	value: z.number().describe('Numeric value for that series on this row'),
})

export const CatalogChartPointSchema = z.object({
	name: z.string().min(1).max(80).describe('Category, slice, bar, or x-axis label'),
	value: z
		.number()
		.optional()
		.describe(
			'Primary numeric value (used by DonutChart, PieChart, BarsList, FunnelChart, RadialBarChart, and single-series BarChart/LineChart/AreaChart/RadarChart)',
		),
	color: z
		.string()
		.max(30)
		.optional()
		.describe('Optional Mantine theme color: teal, blue, green, yellow, orange, red, violet, cyan, or gray'),
	values: z
		.array(CatalogSeriesValueSchema)
		.max(8)
		.optional()
		.describe('Named series values for multi-series BarChart, LineChart, AreaChart, or RadarChart'),
})

export type CatalogChartPoint = z.infer<typeof CatalogChartPointSchema>

export const CatalogChartSeriesSchema = z.object({
	name: z.string().min(1).max(40).describe('Numeric key on each data row (defaults to "value" for single-series)'),
	color: z.string().max(30).optional().describe('Mantine theme color for this series'),
	label: z.string().max(60).optional().describe('Human-readable legend label'),
})

export type CatalogChartSeries = z.infer<typeof CatalogChartSeriesSchema>

export const CatalogSegmentSchema = z.object({
	label: z.string().max(60).optional().describe('Segment label (required for DistributionBar)'),
	value: z.number().describe('Segment count, percentage, or threshold upper bound'),
	color: z.string().max(30).optional().describe('Mantine theme color for this segment'),
})

export type CatalogSegment = z.infer<typeof CatalogSegmentSchema>

export const CatalogTabSpecSchema = z.object({
	value: z.string().min(1).max(40).describe('Tab key matching a child TabPanel props.value'),
	label: z.string().min(1).max(60).describe('Visible tab label'),
})

export type CatalogTabSpec = z.infer<typeof CatalogTabSpecSchema>

export const CatalogNodePropsSchema = z.object({
	text: z.string().max(2000).optional().describe('Body, heading, badge, code, or cell text'),
	title: z.string().max(160).optional().describe('Alert, AccordionItem, TimelineItem, or section title'),
	label: z
		.string()
		.max(120)
		.optional()
		.describe('StatCard metric label, Button label, GaugeChart center label, or Divider label'),
	message: z.string().max(600).optional().describe('Alert or Notification body text'),
	description: z.string().max(600).optional().describe('Supporting description text'),
	value: z
		.string()
		.max(80)
		.optional()
		.describe('Display metric string for StatCard (e.g. "12" or "75%"), or item key for TabPanel / AccordionItem'),
	numericValue: z
		.number()
		.optional()
		.describe('Numeric percentage or metric for GaugeChart, Progress, or RingProgress (e.g. 75)'),
	delta: z.string().max(60).optional().describe('Optional StatCard change or subtitle badge (e.g. "4 done")'),
	deltaColor: z.string().max(30).optional().describe('Mantine color for StatCard delta badge'),
	ring: z.number().min(0).max(100).optional().describe('Optional 0-100 completion ring inside StatCard'),
	min: z.number().optional().describe('Minimum value for GaugeChart (default 0)'),
	max: z.number().optional().describe('Maximum value for GaugeChart (default 100)'),
	target: z.number().optional().describe('Optional goal marker value on GaugeChart'),
	color: z
		.string()
		.max(30)
		.optional()
		.describe('Mantine theme color (teal, blue, green, yellow, orange, red, violet, cyan, gray)'),
	variant: z
		.string()
		.max(30)
		.optional()
		.describe(
			'Component variant (e.g. info, success, warning, error, primary, secondary, outline, light, pills, stacked, percent)',
		),
	usageHint: z
		.enum(['h1', 'h2', 'h3', 'h4', 'body', 'caption', 'label'])
		.optional()
		.describe('Semantic text hierarchy for Text'),
	level: z.number().int().min(1).max(6).optional().describe('Heading order 1-6 for Title'),
	size: z.string().max(16).optional().describe('Mantine size token: xs, sm, md, lg, or xl'),
	icon: z
		.string()
		.max(40)
		.optional()
		.describe(
			'Icon name (e.g. layers, checkcircle, activity, overdue, alert, chart, clock, flame, user, calendar, sparkles)',
		),
	columns: z
		.number()
		.int()
		.min(1)
		.max(6)
		.optional()
		.describe('Responsive column count for Grid (collapses to 1 column on mobile)'),
	gap: z.string().max(16).optional().describe('Spacing token: xs, sm, md, or lg'),
	align: z.string().max(24).optional().describe('Flex alignment (e.g. flex-start, center, stretch)'),
	justify: z.string().max(24).optional().describe('Flex justification (e.g. flex-start, space-between, center)'),
	grow: z.boolean().optional().describe('Grow children equally inside Row'),
	withBorder: z.boolean().optional().describe('Draw a border on Card, Paper, or Table'),
	striped: z.boolean().optional().describe('Stripe rows on Table or Progress'),
	dataKey: z.string().max(40).optional().describe('Category key on chart rows (defaults to "name")'),
	orientation: z.enum(['horizontal', 'vertical']).optional().describe('BarChart, Tabs, or Divider orientation'),
	chartLabel: z.string().max(40).optional().describe('Center label for DonutChart or GaugeChart'),
	barsLabel: z.string().max(60).optional().describe('Column header above BarsList names'),
	valueLabel: z.string().max(60).optional().describe('Column header above BarsList values or default series label'),
	withLegend: z.boolean().optional().describe('Show chart legend (default true)'),
	withLabels: z
		.boolean()
		.optional()
		.describe('Show slice/stage labels on DonutChart, PieChart, RadialBarChart, or FunnelChart'),
	height: z.number().min(40).max(520).optional().describe('Chart height in pixels (default 220)'),
	chartSize: z
		.number()
		.min(80)
		.max(360)
		.optional()
		.describe('Pixel diameter/size for DonutChart, PieChart, GaugeChart, RingProgress, or FunnelChart'),
	thickness: z
		.number()
		.min(4)
		.max(48)
		.optional()
		.describe('Arc thickness for DonutChart, GaugeChart, RingProgress, or RadialBarChart'),
	defaultValue: z.string().max(60).optional().describe('Initial active value for Tabs or Accordion'),
	multiple: z.boolean().optional().describe('Allow multiple open items in Accordion'),
	actionPrompt: z
		.string()
		.max(240)
		.optional()
		.describe('When set on a Button, clicking sends this follow-up prompt in chat'),
	actionTaskId: z.string().max(80).optional().describe('When set on a Button, clicking opens this task detail inline'),
	data: z.array(CatalogChartPointSchema).max(40).optional().describe('Data points for charts and BarsList'),
	series: z
		.array(CatalogChartSeriesSchema)
		.max(8)
		.optional()
		.describe('Named series for BarChart, LineChart, AreaChart, or RadarChart'),
	segments: z
		.array(CatalogSegmentSchema)
		.max(12)
		.optional()
		.describe('Labeled segments for DistributionBar, RingProgress, or GaugeChart thresholds'),
	sparkline: z.array(z.number()).max(40).optional().describe('Numeric trend values for Sparkline or StatCard'),
	tabs: z
		.array(CatalogTabSpecSchema)
		.max(8)
		.optional()
		.describe('Tab definitions for Tabs (pair with TabPanel children)'),
})

export type CatalogNodeProps = z.infer<typeof CatalogNodePropsSchema>

export const CatalogNodeSchema = z.object({
	id: z.string().min(1).max(60).describe('Unique node id within this view (include a root node matching root)'),
	type: z
		.string()
		.min(1)
		.max(40)
		.describe(
			'Allowlisted Mantine catalog component: Column, Row, Grid, Card, Paper, Divider, Title, Text, Badge, Code, Blockquote, ThemeIcon, Alert, StatCard, DistributionBar, BarChart, BarsList, DonutChart, PieChart, LineChart, AreaChart, GaugeChart, RadarChart, RadialBarChart, FunnelChart, Sparkline, Progress, RingProgress, Tabs, TabPanel, Accordion, AccordionItem, Timeline, TimelineItem, Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell, or Button',
		),
	props: CatalogNodePropsSchema.optional().describe('Visual, chart data, or interactive properties'),
	child: z
		.string()
		.max(60)
		.optional()
		.describe('Single child node id (for Card, TabPanel, TimelineItem, TableCell, etc.)'),
	children: z
		.array(z.string().min(1).max(60))
		.max(60)
		.optional()
		.describe('Ordered child node ids (for Column, Row, Grid, Card, Tabs, Accordion, Timeline, Table, etc.)'),
})

export type CatalogNode = z.infer<typeof CatalogNodeSchema>

export const ShowCatalogViewInputSchema = z.object({
	title: z.string().max(120).optional().describe('Optional heading displayed above the composed view'),
	root: z.string().min(1).max(60).default('root').describe('Id of the root node in nodes (defaults to "root")'),
	nodes: z
		.array(CatalogNodeSchema)
		.min(1)
		.max(120)
		.describe('Flat list of Mantine + @mantine/charts A2UI nodes to render inline'),
})

export type ShowCatalogViewInput = z.infer<typeof ShowCatalogViewInputSchema>

/** URL search for the tasks list, including assignee, due filters, and bulk selection. */
export const TasksListSearchSchema = TaskFilterSchema.extend({
	selected: z
		.array(z.string().min(1))
		.max(MAX_BULK_TASK_SELECTION)
		.optional()
		.describe('Task ids selected for a bulk status change. Omitted from the task query.'),
	bulkStatus: TaskStatusSchema.optional().describe(
		'Target status selected in the bulk action toolbar. Defaults to done when omitted.',
	),
})

export type TasksListSearch = z.infer<typeof TasksListSearchSchema>

export const AssigneeOptionSchema = z.object({
	email: z.string().describe('Assignee email present on at least one task'),
	name: z.string().optional().describe('Profile display name when the repository has one'),
})

export type AssigneeOption = z.infer<typeof AssigneeOptionSchema>

export const AssigneeOptionListSchema = z.array(AssigneeOptionSchema)

export const BulkTaskStatusInputSchema = z.object({
	taskIds: z.array(z.string().min(1)).min(1).max(MAX_BULK_TASK_SELECTION).describe('Task ids to update'),
	status: TaskStatusSchema.describe('Status to set on every task the caller created'),
})

export type BulkTaskStatusInput = z.infer<typeof BulkTaskStatusInputSchema>

export const BulkTaskStatusRefusalSchema = z.object({
	taskId: z.string().describe('Task id that was not changed'),
	title: z.string().optional().describe('Task title when the row exists'),
	reason: z.string().describe('Why this row was left unchanged'),
})

export const BulkTaskStatusResultSchema = z.object({
	updated: z.array(TaskSchema).describe('Tasks whose status changed'),
	refused: z.array(BulkTaskStatusRefusalSchema).describe('Tasks left unchanged'),
})

export type BulkTaskStatusResult = z.infer<typeof BulkTaskStatusResultSchema>

/** Filterable task fields that support distinct-value discovery against real data. */
export const DistinctValueFieldSchema = z
	.enum(DISTINCT_VALUE_FIELDS)
	.describe('Task field to collect distinct values from: assignee, status, or priority')

export const DistinctValuesInputSchema = z.object({
	field: DistinctValueFieldSchema,
})

export type DistinctValuesInput = z.infer<typeof DistinctValuesInputSchema>

export const DistinctValueListSchema = z
	.array(z.string().min(1))
	.describe('Distinct nonempty values currently present for a filterable task field')

export const UserProfileByEmailSchema = z.object({
	email: z.string().describe('Email address of the user whose profile to look up'),
})

export const TaskIdInputSchema = z.object({
	taskId: z.string().describe('The unique ID of the task'),
})

export const UpdateTaskInputSchema = TaskIdInputSchema.extend({
	updates: TaskInputSchema.partial().describe(
		'Fields to update (title, description, status, priority, assignee, dueDate). Null clears dueDate, description, or assignee. Omit a field to leave it unchanged.',
	),
})

export type UpdateTaskInput = z.infer<typeof UpdateTaskInputSchema>

// ---------------------------------------------------------------------------
// API response wrapper for mutations
// ---------------------------------------------------------------------------

export const AppErrorSchema = z.object({
	message: z.string().describe('Human-readable error message'),
	code: z.number().optional().describe('HTTP status code'),
})

export type AppError = z.infer<typeof AppErrorSchema>

/** Normalized mutation response. UI callers get this from `processResponse()`. */
export interface ProcessedResponse<T> {
	data?: T
	error?: AppError
}
