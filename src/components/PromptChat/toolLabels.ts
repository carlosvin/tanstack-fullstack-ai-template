/** Maps tool call names to user-friendly loading labels. */
export function getToolLabel(toolName: string): string {
	const labels: Record<string, string> = {
		getTasks: 'searching tasks',
		getTask: 'loading task details',
		getDistinctValues: 'checking filter options',
		getAssigneeOptions: 'loading assignees',
		getUserProfile: 'looking up profile',
		getAppRuntimeInfo: 'checking app info',
		navigate: 'opening page',
		invalidateRouter: 'refreshing data',
		getUserAccess: 'checking access roles',
		getCurrentUserContext: 'checking permissions',
		updateUserPreferences: 'updating preferences',
		createTask: 'creating task',
		updateTask: 'updating task',
		updateTasksStatus: 'updating tasks',
		deleteTask: 'deleting task',
		showTasksView: 'showing tasks',
		showTaskView: 'showing a task',
		showCatalogView: 'rendering visual view',
	}
	return labels[toolName] ?? toolName
}
