import { test as base, expect, type Page } from '@playwright/test'
import { assistantSse, mockChatSse, toolCallSse } from './chatSse'

function chartToolSse(): string {
	return toolCallSse({
		runId: 'run-chart',
		toolCallId: 'call-chart',
		toolCallName: 'showTasksView',
		messageId: 'a-chart',
		args: JSON.stringify({ presentation: 'chart' }),
		result: {
			tasks: [
				{
					id: 'task-1',
					title: 'Set up project repository',
					description: 'Initialize git and CI',
					status: 'done',
					priority: 'high',
					assignee: 'alice@example.com',
					createdAt: '2026-01-01T00:00:00.000Z',
					updatedAt: '2026-01-02T00:00:00.000Z',
				},
				{
					id: 'task-2',
					title: 'Draft release notes',
					description: 'Summarize changes',
					status: 'pending',
					priority: 'medium',
					assignee: 'bob@example.com',
					dueDate: '2026-09-01',
					createdAt: '2026-01-01T00:00:00.000Z',
					updatedAt: '2026-01-02T00:00:00.000Z',
				},
			],
			presentation: 'chart',
			asOf: '2026-10-17',
		},
		text: 'Here is the chart view.',
	})
}

function catalogToolSse(): string {
	return toolCallSse({
		runId: 'run-catalog',
		toolCallId: 'call-catalog',
		toolCallName: 'showCatalogView',
		messageId: 'a-catalog',
		result: {
			catalog: {
				title: 'Custom snapshot',
				root: 'root',
				nodes: [
					{ id: 'root', type: 'Column', children: ['kpi', 'ask'] },
					{
						id: 'kpi',
						type: 'StatCard',
						props: { label: 'Open tasks', value: '4', icon: 'layers', color: 'teal' },
					},
					{
						id: 'ask',
						type: 'Button',
						props: { label: 'Show overdue next', actionPrompt: 'Show overdue tasks' },
					},
				],
			},
		},
		text: 'Custom catalog ready.',
	})
}

async function openComposer(page: Page, mode: 'side' | 'agentic' | 'prompt-first') {
	if (mode === 'side') {
		await page.getByRole('button', { name: 'Open AI chat' }).click()
		return page.getByRole('dialog')
	}
	return page
}

async function sendPrompt(page: Page, mode: 'side' | 'agentic' | 'prompt-first', text: string) {
	const scope = await openComposer(page, mode)
	const input =
		mode === 'agentic'
			? scope.getByPlaceholder('Ask in plain language...')
			: scope.getByPlaceholder('Type a message...')
	await expect(input).toBeVisible()
	await input.fill(text)
	await scope.getByRole('button', { name: 'Send' }).click()
	return scope
}

const modes = [
	{ name: 'side', baseURL: 'http://localhost:3000', mode: 'side' as const },
	{ name: 'agentic', baseURL: 'http://localhost:3001', mode: 'agentic' as const },
	{ name: 'prompt-first', baseURL: 'http://localhost:3002', mode: 'prompt-first' as const },
]

for (const { name, baseURL, mode } of modes) {
	const test = base.extend({
		page: async ({ browser }, use) => {
			const context = await browser.newContext({ baseURL })
			const page = await context.newPage()
			await use(page)
			await context.close()
		},
	})

	test.describe(`A2UI charts across ${name}`, () => {
		test('renders showTasksView chart presentation', async ({ page }) => {
			await mockChatSse(page, chartToolSse())
			await page.goto('/')
			const scope = await sendPrompt(page, mode, 'Chart my tasks')
			await expect(scope.getByText('Chart my tasks')).toBeVisible()
			await expect(scope.getByTestId('task-view')).toBeVisible({ timeout: 15_000 })
			await expect(scope.getByText('Status mix')).toBeVisible()
			await expect(scope.getByText('Priority')).toBeVisible()
			await expect(scope.getByText('Here is the chart view.')).toBeVisible()
		})

		test('renders showCatalogView composition and send-prompt action', async ({ page }) => {
			const bodies = [catalogToolSse(), assistantSse('Showing overdue tasks next.', 'run-follow', 'a-follow')]
			let index = 0
			await mockChatSse(page, () => bodies[Math.min(index++, bodies.length - 1)] ?? bodies[0])

			await page.goto('/')
			const scope = await sendPrompt(page, mode, 'Build a custom KPI view')
			await expect(scope.getByTestId('task-view')).toBeVisible({ timeout: 15_000 })
			await expect(scope.getByText('Custom snapshot')).toBeVisible()
			await expect(scope.getByText('Open tasks')).toBeVisible()
			await scope.getByRole('button', { name: 'Show overdue next' }).click()
			await expect(scope.getByText('Show overdue tasks')).toBeVisible()
			await expect(scope.getByText('Showing overdue tasks next.')).toBeVisible()
		})
	})
}
