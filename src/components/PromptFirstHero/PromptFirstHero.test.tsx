import { fireEvent, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PromptFirstHero } from '@/components/PromptFirstHero/PromptFirstHero'
import type { Task } from '@/services/schemas/schemas'
import { renderWithProviders } from '@/test-utils/renderWithRouter'

const mockSendMessage = vi.fn()

vi.mock('@/components/PromptChat/PromptChatContext', () => ({
	usePromptChat: () => ({
		sendMessage: mockSendMessage,
	}),
}))

vi.mock('@/components/Link/Link', () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

const sampleTasks: Task[] = [
	{
		id: 'task-1',
		title: 'Task 1',
		status: 'pending',
		priority: 'high',
		createdAt: '2025-01-15T09:00:00Z',
		updatedAt: '2025-01-16T14:30:00Z',
	},
]

describe('PromptFirstHero', () => {
	it('renders heading, task count badge, and suggestion prompt buttons', () => {
		renderWithProviders(<PromptFirstHero tasks={sampleTasks} />)

		expect(screen.getByRole('heading', { name: /how can i help you today/i })).toBeTruthy()
		expect(screen.getByText('1 tasks in workspace')).toBeTruthy()
		expect(screen.getByText('Chart my tasks')).toBeTruthy()
		expect(screen.getByText('Show kanban board')).toBeTruthy()
	})

	it('calls sendMessage when a suggestion prompt is clicked', () => {
		renderWithProviders(<PromptFirstHero tasks={sampleTasks} />)

		const promptButton = screen.getByText('Chart my tasks')
		fireEvent.click(promptButton)

		expect(mockSendMessage).toHaveBeenCalledWith('Chart my tasks')
	})

	it('prefers onPrompt over sendMessage when provided', () => {
		const onPrompt = vi.fn()
		renderWithProviders(<PromptFirstHero tasks={sampleTasks} onPrompt={onPrompt} />)

		fireEvent.click(screen.getByText('Show my tasks'))

		expect(onPrompt).toHaveBeenCalledWith('Show my tasks')
		expect(mockSendMessage).not.toHaveBeenCalled()
	})

	it('renders a link to browse tasks directly', () => {
		renderWithProviders(<PromptFirstHero tasks={sampleTasks} />)

		const browseLink = screen.getByRole('link', { name: /browse all tasks directly/i })
		expect(browseLink.getAttribute('href')).toBe('/tasks')
	})
})
