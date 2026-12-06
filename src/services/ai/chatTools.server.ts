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
import type { PromptConcept } from '@/services/schemas/shellSession'

const readOnlyTools = [
	getTasksTool,
	getTaskTool,
	getDistinctValuesTool,
	getAssigneeOptionsTool,
	getUserProfileTool,
	getUserAccessTool,
	getAppRuntimeInfoTool,
	getCurrentUserContextTool,
	showTasksViewTool,
	showTaskViewTool,
]

const mutationTools = [updateUserPreferencesTool, createTaskTool, updateTaskTool, updateTasksStatusTool, deleteTaskTool]

export function getChatTools(promptConcept: PromptConcept, sharedPromptAutoRun: boolean) {
	const tools = [...readOnlyTools, ...(sharedPromptAutoRun ? [] : mutationTools)]
	return promptConcept === 'agentic' ? tools : [...tools, navigateToolDef, invalidateRouterToolDef]
}
