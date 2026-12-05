import { expect, test } from '@playwright/test'
import { assistantSse, errorSse, mockChatSse } from './chatSse'

test.describe('AI chat', () => {
	test('GET /api/chat reports availability without crashing', async ({ request }) => {
		const response = await request.get('/api/chat')
		expect(response.ok()).toBeTruthy()
		const payload = (await response.json()) as { available: boolean }
		expect(payload).toEqual({ available: expect.any(Boolean) })
	})

	test('Ask AI opens the drawer, streams a reply, and follows markdown links', async ({ page }) => {
		await mockChatSse(
			page,
			assistantSse('Here are the [in-progress tasks](/tasks?status=in-progress) and [task one](/tasks/task-1).'),
		)

		await page.goto('/')
		await expect(page.getByRole('button', { name: 'Open AI chat' })).toBeVisible()
		await page.getByRole('button', { name: 'Open AI chat' }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Ask me anything about your tasks!')).toBeVisible()

		await dialog.getByPlaceholder('Type a message...').fill('Show in-progress tasks')
		await dialog.getByRole('button', { name: 'Send' }).click()

		await expect(dialog.getByText('Show in-progress tasks')).toBeVisible()
		await expect(dialog.getByRole('link', { name: 'in-progress tasks' })).toBeVisible()
		await expect(dialog.getByRole('link', { name: 'task one' })).toBeVisible()

		await dialog.getByRole('link', { name: 'in-progress tasks' }).click()
		await expect(page).toHaveURL(/\/tasks\?status=in-progress/)
		await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
	})

	test('shows a stream error instead of hanging', async ({ page }) => {
		await mockChatSse(page, errorSse('Incorrect API key provided'))

		await page.goto('/')
		await page.getByRole('button', { name: 'Open AI chat' }).click()

		const dialog = page.getByRole('dialog')
		await dialog.getByPlaceholder('Type a message...').fill('hello')
		await dialog.getByRole('button', { name: 'Send' }).click()

		// Client may surface RUN_ERROR text or a generic alert; either proves the stream did not hang.
		await expect(dialog.getByRole('alert')).toBeVisible()
	})
})
