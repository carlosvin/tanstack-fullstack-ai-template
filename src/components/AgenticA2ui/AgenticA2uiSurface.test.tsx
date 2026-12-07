import { MantineProvider } from '@mantine/core'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('mermaid', () => ({
	default: {
		initialize: vi.fn(),
		render: vi.fn(async () => ({
			svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>diagram</text></svg>',
		})),
	},
}))

import { AgenticA2uiSurface } from '@/components/AgenticA2ui/AgenticA2uiSurface'
import { buildTaskViewMessages } from '@/services/a2ui/taskViewMessages'
import type { Task } from '@/services/schemas/schemas'

const task: Task = {
	id: 'task-1',
	title: 'Ship the report',
	description: 'Quarterly summary',
	status: 'pending',
	priority: 'high',
	assignee: 'ada@example.com',
	createdAt: '2026-01-01T00:00:00.000Z',
	updatedAt: '2026-01-02T00:00:00.000Z',
}

function renderSurface(colorScheme: 'light' | 'dark', onAction = vi.fn()) {
	return render(
		<MantineProvider defaultColorScheme={colorScheme}>
			<AgenticA2uiSurface messages={buildTaskViewMessages({ tasks: [task] })} onAction={onAction} />
		</MantineProvider>,
	)
}

describe('AgenticA2uiSurface', () => {
	it('renders the task card in light and dark schemes', async () => {
		const { unmount } = renderSurface('light')
		expect(await screen.findByText('Ship the report')).toBeTruthy()
		expect(screen.getByText('Pending')).toBeTruthy()
		unmount()
		renderSurface('dark')
		expect(await screen.findByText('Ship the report')).toBeTruthy()
		expect(screen.getByText('ada@example.com')).toBeTruthy()
	})

	it('opens the named task from the card without showing the id', async () => {
		const onAction = vi.fn()
		renderSurface('light', onAction)
		const card = await screen.findByRole('button', { name: /^Ship the report/ })
		expect(card.textContent).not.toContain('task-1')
		const label = card.querySelector('[class*="label"]')
		expect(label?.getAttribute('style') ?? '').toMatch(/text-align:\s*left/)
		fireEvent.click(card)
		expect(onAction).toHaveBeenCalledWith(
			expect.objectContaining({
				actionName: 'open-task',
				context: expect.objectContaining({ taskId: 'task-1', title: 'Ship the report' }),
			}),
		)
	})

	it('renders a table with column headers', async () => {
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={buildTaskViewMessages({ tasks: [task], presentation: 'table' })}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(await screen.findByRole('columnheader', { name: 'Title' })).toBeTruthy()
		expect(screen.getByRole('columnheader', { name: 'Status' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ship the report' })).toBeTruthy()
		expect(screen.queryByText('task-1')).toBeNull()
	})

	it('renders a Mermaid flowchart surface', async () => {
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={buildTaskViewMessages({ tasks: [task], presentation: 'flowchart' })}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(screen.queryByText('Ship the report')).toBeNull()
	})

	it('renders a Mermaid gantt surface', async () => {
		const dated = { ...task, dueDate: '2026-11-15' }
		const messages = buildTaskViewMessages({ tasks: [dated], presentation: 'gantt' })
		expect(JSON.stringify(messages)).not.toContain('"Card":')
		render(
			<MantineProvider>
				<AgenticA2uiSurface messages={messages} onAction={vi.fn()} />
			</MantineProvider>,
		)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
	})
	it('renders chart totals and the status mix', async () => {
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={buildTaskViewMessages({
						tasks: [task, { ...task, id: 'task-2', title: 'File the notes', status: 'done' }],
						presentation: 'chart',
						asOf: '2026-10-17',
					})}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(await screen.findByText('Status mix')).toBeTruthy()
		expect(screen.getByText('Total')).toBeTruthy()
		expect(screen.getAllByText('2').length).toBeGreaterThan(0)
		expect(screen.getByText('Pending 1')).toBeTruthy()
		expect(screen.getByText('Done 1')).toBeTruthy()
		expect(screen.getByText('Priority')).toBeTruthy()
	})

	it('renders kanban lanes and a timeline item', async () => {
		const { unmount } = render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={buildTaskViewMessages({ tasks: [task], presentation: 'kanban' })}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(await screen.findAllByText('Pending')).toHaveLength(2)
		expect(screen.getByText('Ship the report')).toBeTruthy()
		expect(screen.getAllByText('None')).toHaveLength(3)
		unmount()
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={buildTaskViewMessages({
						tasks: [{ ...task, dueDate: '2026-10-01' }],
						presentation: 'timeline',
						asOf: '2026-10-17',
					})}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(await screen.findAllByText('Overdue 2026-10-01')).toHaveLength(2)
	})

	it('renders the detail view and sends the list action', async () => {
		const onAction = vi.fn()
		render(
			<MantineProvider>
				<AgenticA2uiSurface messages={buildTaskViewMessages({ task })} onAction={onAction} />
			</MantineProvider>,
		)
		expect(await screen.findByText('Quarterly summary')).toBeTruthy()
		expect(screen.getByText('Ship the report')).toBeTruthy()
		expect(screen.queryByText('task-1')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'All tasks' }))
		expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ actionName: 'back-to-list' }))
	})

	it('renders catalog adapters beyond the task cards and drops an unknown type', async () => {
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={[
						{
							surfaceUpdate: {
								surfaceId: '@default',
								components: [
									{
										id: 'root',
										component: {
											Column: { children: { explicitList: ['alert', 'progress', 'acc', 'mystery'] } },
										},
									},
									{
										id: 'alert',
										component: {
											Alert: {
												title: { literalString: 'Heads up' },
												message: { literalString: 'All set' },
											},
										},
									},
									{ id: 'progress', component: { Progress: { value: { literalNumber: 40 } } } },
									{ id: 'acc', component: { Accordion: { children: { explicitList: ['item'] } } } },
									{
										id: 'item',
										component: {
											AccordionItem: {
												title: { literalString: 'Details' },
												value: { literalString: 'details' },
												child: 'body',
											},
										},
									},
									{ id: 'body', component: { Text: { text: { literalString: 'Inside the accordion' } } } },
									{ id: 'mystery', component: { Sparkline: { text: { literalString: 'Should not appear' } } } },
								],
							},
						},
						{ beginRendering: { surfaceId: '@default', root: 'root' } },
					]}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(await screen.findByText('Heads up')).toBeTruthy()
		expect(screen.getByText('All set')).toBeTruthy()
		expect(screen.getByRole('progressbar')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Details' })).toBeTruthy()
		expect(screen.queryByText('Should not appear')).toBeNull()
	})

	it('renders nothing for a component type outside the catalog', async () => {
		render(
			<MantineProvider>
				<AgenticA2uiSurface
					messages={[
						{
							surfaceUpdate: {
								surfaceId: '@default',
								components: [{ id: 'root', component: { NotAWidget: { text: { literalString: 'pwned' } } } }],
							},
						},
						{ beginRendering: { surfaceId: '@default', root: 'root' } },
					]}
					onAction={vi.fn()}
				/>
			</MantineProvider>,
		)
		expect(screen.queryByText('pwned')).toBeNull()
		expect(await screen.findByTestId('task-view')).toBeTruthy()
		expect(screen.queryByText('pwned')).toBeNull()
	})
})
