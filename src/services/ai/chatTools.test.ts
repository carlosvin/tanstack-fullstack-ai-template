import { describe, expect, it } from 'vitest'
import { getChatTools } from '@/services/ai/chatTools.server'

describe('getChatTools', () => {
	it('limits auto-run shared prompts to read-only tools', () => {
		const toolNames = getChatTools('side', true).map((tool) => tool.name)

		expect(toolNames).toEqual(expect.arrayContaining(['getTasks', 'showTasksView', 'navigate']))
		expect(toolNames).not.toEqual(
			expect.arrayContaining(['updateUserPreferences', 'createTask', 'updateTask', 'updateTasksStatus', 'deleteTask']),
		)
	})
})
