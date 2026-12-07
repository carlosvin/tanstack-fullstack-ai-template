/**
 * Agentic task-view tools.
 *
 * These return task data only. The shell builds the A2UI surface from that
 * payload. They are not linked to an HTML resource.
 */

import { toolDefinition } from '@tanstack/ai'
import { createSafeServerTool } from '@/services/ai/serverTool'
import { getTask, getTasks } from '@/services/api/serverFns'
import {
	CalendarDateSchema,
	type ShowTasksViewInput,
	ShowTasksViewInputSchema,
	type TaskFilter,
	TaskIdInputSchema,
} from '@/services/schemas/schemas'
import { isDemoTestEmail } from '@/utils/testAuth.server'

/** Demo visitors are not assignees. Drop that filter so "my tasks" shows the list. */
export function withoutDemoAssignee(filter: TaskFilter): TaskFilter {
	if (!filter.assignee || !isDemoTestEmail(filter.assignee)) return filter
	const { assignee: _assignee, ...rest } = filter
	return rest
}

/** Split the view choice from the repository filter. Cards are the default. */
export function taskListRequest(args: ShowTasksViewInput): {
	filter: TaskFilter
	presentation: 'cards' | 'table' | 'kanban' | 'timeline' | 'chart' | 'flowchart' | 'gantt'
} {
	const { presentation, ...filter } = args
	const view =
		presentation === 'table' ||
		presentation === 'kanban' ||
		presentation === 'timeline' ||
		presentation === 'chart' ||
		presentation === 'flowchart' ||
		presentation === 'gantt'
			? presentation
			: 'cards'
	return {
		filter: withoutDemoAssignee(filter),
		presentation: view,
	}
}

export const showTasksViewTool = createSafeServerTool(
	toolDefinition({
		name: 'showTasksView',
		description:
			'Show the task list inline as a visual view. Set presentation to "flowchart" for a status workflow, "gantt" for a due-date schedule, "chart" for counts, mixes, or comparisons, "timeline" for due dates and overdue work, "kanban" for a status board, "table" for scanning many rows, or "cards" when the user is picking or opening tasks. Omit presentation for the card grid. Prefer this over getTasks when the user needs to see tasks. Returns the tasks and the presentation.',
		inputSchema: ShowTasksViewInputSchema,
	}),
	async (args) => {
		const { filter, presentation } = taskListRequest(args)
		const tasks = await getTasks({ data: filter })
		return { tasks, presentation, ...(filter.asOf ? { asOf: filter.asOf } : {}) }
	},
)

export const showTaskViewTool = createSafeServerTool(
	toolDefinition({
		name: 'showTaskView',
		description:
			'Show one task inline. Call this when the user opens or names a single task. Pass taskId. Returns the task. Do not list other tasks instead.',
		inputSchema: TaskIdInputSchema.extend({
			asOf: CalendarDateSchema.optional().describe(
				'Local calendar date YYYY-MM-DD from browser context, so the detail badge can say Overdue.',
			),
		}),
	}),
	async (args) => {
		const task = await getTask({ data: { taskId: args.taskId } })
		if (!task) return { error: 'Task not found.', code: 404 }
		return { task, ...(args.asOf ? { asOf: args.asOf } : {}) }
	},
)
