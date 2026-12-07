import { notifications } from '@mantine/notifications'
import type { UIMessage } from '@tanstack/ai-react'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgenticMessageItems } from '@/components/AgenticShell/AgenticThread'
import { MessageBubble } from '@/components/PromptChat/MessageBubble'
import { renderWithProviders } from '@/test-utils/renderWithRouter'

vi.mock('mermaid', () => ({
	default: {
		initialize: vi.fn(),
		render: vi.fn(async () => ({
			svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>diagram</text></svg>',
		})),
	},
}))

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

const message: UIMessage = { id: 'user-1', role: 'user', parts: [{ type: 'text', content: 'Show tasks' }] }

describe('prompt share controls', () => {
	it.each(['auto', 'prefill'] as const)('copies a %s link with notification', async (mode) => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		vi.stubGlobal('navigator', { clipboard: { writeText } })
		vi.spyOn(notifications, 'show').mockReturnValue('notice')
		renderWithProviders(<MessageBubble message={message} shareable />)
		fireEvent.click(screen.getByRole('button', { name: 'Share prompt' }))
		fireEvent.click(
			await screen.findByRole('menuitem', {
				name: `Copy ${mode === 'auto' ? 'auto-run' : 'prefill'} prompt link`,
				hidden: true,
			}),
		)
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
		const href: string = writeText.mock.calls[0]?.[0]
		const url = new URL(href)
		expect(url.searchParams.get('prompt')).toBe('Show tasks')
		expect(url.searchParams.get('promptMode')).toBe(mode === 'prefill' ? 'prefill' : null)
		expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({ color: 'green' }))
	})

	it('reports clipboard denial', async () => {
		vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Clipboard denied')) } })
		vi.spyOn(notifications, 'show').mockReturnValue('notice')
		renderWithProviders(<MessageBubble message={message} shareable />)
		fireEvent.click(screen.getByRole('button', { name: 'Share prompt' }))
		fireEvent.click(await screen.findByRole('menuitem', { name: 'Copy auto-run prompt link', hidden: true }))
		await waitFor(() => expect(notifications.show).toHaveBeenCalledWith({ message: 'Clipboard denied', color: 'red' }))
	})

	it('offers sharing only on real user messages, not assistant or synthetic detail titles', () => {
		renderWithProviders(
			<AgenticMessageItems
				messages={[message, { id: 'assistant', role: 'assistant', parts: [{ type: 'text', content: 'Hello' }] }]}
				opened={[{ id: 'detail', taskId: 'a', title: 'Synthetic title', resultText: '' }]}
				today="2026-01-01"
				onPrompt={vi.fn()}
				markdownLinkComponent={({ children }) => <span>{children}</span>}
			/>,
		)
		expect(screen.getAllByRole('button', { name: 'Share prompt' })).toHaveLength(1)
	})
})

describe('assistant mermaid fences', () => {
	it('draws a closed mermaid fence as a diagram', async () => {
		const assistant: UIMessage = {
			id: 'a1',
			role: 'assistant',
			parts: [{ type: 'text', content: 'Chart:\n\n```mermaid\nflowchart LR\nA-->B\n```\n' }],
		}
		renderWithProviders(<MessageBubble message={assistant} />)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
	})

	it('keeps an incomplete mermaid fence as a code block', () => {
		const assistant: UIMessage = {
			id: 'a2',
			role: 'assistant',
			parts: [{ type: 'text', content: 'Streaming:\n\n```mermaid\nflowchart LR\nA-->B' }],
		}
		renderWithProviders(<MessageBubble message={assistant} />)
		expect(screen.queryByTestId('mermaid-diagram')).toBeNull()
		expect(screen.getByText(/flowchart LR/)).toBeTruthy()
	})
})
