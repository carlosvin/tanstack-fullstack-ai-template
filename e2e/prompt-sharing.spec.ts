import { test as base, expect } from '@playwright/test'
import { assistantSse } from './chatSse'

const modes = [
	{ name: 'side', baseURL: 'http://127.0.0.1:3000', path: '/tasks?status=done' },
	{ name: 'prompt-first', baseURL: 'http://127.0.0.1:3002', path: '/tasks?status=done' },
	{ name: 'agentic', baseURL: 'http://127.0.0.1:3001', path: '/' },
] as const

for (const { name, baseURL, path } of modes) {
	const test = base.extend({
		page: async ({ browser }, use) => {
			const context = await browser.newContext({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
			const page = await context.newPage()
			await use(page)
			await context.close()
		},
	})

	test.describe(`Prompt sharing in ${name}`, () => {
		test('copies and opens auto-run and prefill links without replay', async ({ page }) => {
			const requests: unknown[] = []
			await page.route('**/api/chat', async (route) => {
				if (route.request().method() === 'GET') {
					await route.fulfill({ json: { available: true } })
					return
				}
				requests.push(route.request().postDataJSON())
				await route.fulfill({
					contentType: 'text/event-stream',
					body: assistantSse('Shared prompt received', `run-${requests.length}`, `a-${requests.length}`),
				})
			})
			await page.goto(path)
			if (name === 'side') await page.getByRole('button', { name: 'Open AI chat' }).click()
			const input = page.getByPlaceholder(name === 'agentic' ? 'Ask in plain language...' : 'Type a message...')
			await input.fill('123')
			await page.getByRole('button', { name: 'Send', exact: true }).click()
			await expect(page.getByText('Shared prompt received', { exact: true })).toBeVisible()

			await page.getByRole('button', { name: 'Share prompt' }).click()
			await page.getByRole('menuitem', { name: 'Copy auto-run prompt link' }).click()
			await expect(page.getByText('Auto-run prompt link copied', { exact: true })).toBeVisible()
			const autoHref = await page.evaluate(() => navigator.clipboard.readText())
			const autoUrl = new URL(autoHref)
			expect(autoUrl.origin).toBe(baseURL)
			expect(autoUrl.searchParams.has('prompt')).toBe(true)
			const before = requests.length
			await page.goto(autoHref)
			await expect(page.getByText('Shared prompt received', { exact: true })).toBeVisible()
			await expect.poll(() => requests.length).toBe(before + 1)
			await expect(page).not.toHaveURL(/[?&]prompt=/)
			if (name === 'side') {
				expect(new URL(page.url()).pathname).toBe('/tasks')
				expect(new URL(page.url()).searchParams.get('status')).toBe('done')
				await expect(page.getByRole('dialog')).toBeVisible()
			} else {
				expect(new URL(page.url()).pathname).toBe('/')
			}
			const body = requests.at(-1)
			expect(body).toMatchObject({
				messages: expect.arrayContaining([expect.objectContaining({ role: 'user', content: '123' })]),
			})
			if (name === 'agentic') {
				expect(body).toMatchObject({ forwardedProps: { browserContext: { surface: 'agentic' } } })
			} else {
				expect(body).toMatchObject({
					forwardedProps: {
						browserContext: {
							currentPathname: new URL(autoHref).pathname,
							currentSearch: new URL(autoHref).searchParams.has('status') ? '?status=done' : '',
						},
					},
				})
			}

			await page.reload()
			await expect(page).not.toHaveURL(/[?&]prompt=/)
			if (name === 'side') await page.getByRole('button', { name: 'Open AI chat' }).click()
			await expect(input).toBeVisible()
			expect(requests).toHaveLength(before + 1)
			await page.goto(autoHref)
			await expect(page.getByText('Shared prompt received', { exact: true })).toBeVisible()
			await expect.poll(() => requests.length).toBe(before + 2)
			await page.getByRole('button', { name: 'Share prompt' }).click()
			await page.getByRole('menuitem', { name: 'Copy prefill prompt link' }).click()
			await expect(page.getByText('Prefill prompt link copied', { exact: true })).toBeVisible()
			const prefillHref = await page.evaluate(() => navigator.clipboard.readText())
			const beforePrefill = requests.length
			await page.goto(prefillHref)
			await expect(input).toHaveValue('123')
			await expect(page).not.toHaveURL(/[?&]prompt=/)
			expect(requests).toHaveLength(beforePrefill)
		})

		test('opens direct links on narrow screens in both color schemes', async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 })
			let requestBody: unknown
			await page.route('**/api/chat', (route) => {
				requestBody = route.request().postDataJSON()
				return route.fulfill({
					contentType: 'text/event-stream',
					body: assistantSse('Mobile prompt received'),
				})
			})
			for (const colorScheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme })
				const sourcePath = name === 'agentic' ? '/tasks' : path
				const prompt = colorScheme === 'dark' ? 'x'.repeat(128) : 'Mobile prompt'
				await page.goto(`${sourcePath}${sourcePath.includes('?') ? '&' : '?'}prompt=${encodeURIComponent(prompt)}`)
				await expect(page.getByText('Mobile prompt received', { exact: true })).toBeVisible()
				const share = page.getByRole('button', { name: 'Share prompt' })
				await expect(share).toBeVisible()
				await expect
					.poll(async () => share.evaluate((el) => el.getBoundingClientRect().width))
					.toBeGreaterThanOrEqual(44)
				await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
				expect(requestBody).toMatchObject({
					forwardedProps: {
						browserContext:
							name === 'agentic'
								? { surface: 'agentic' }
								: { currentPathname: '/tasks', currentSearch: '?status=done' },
					},
				})
				await share.click()
				await expect(page.getByRole('menuitem', { name: 'Copy auto-run prompt link' })).toBeVisible()
				await expect(page.getByRole('menu')).toHaveCSS('opacity', '1')
				await page.screenshot({ path: test.info().outputPath(`${name}-${colorScheme}-prompt-sharing.png`) })
			}
		})

		test('cleans invalid links with an explicit notice and no chat request', async ({ page }) => {
			let requests = 0
			await page.route('**/api/chat', (route) => {
				requests++
				return route.fulfill({ body: assistantSse('Unexpected request') })
			})
			const sourcePath = name === 'agentic' ? '/tasks' : path
			await page.goto(`${sourcePath}${sourcePath.includes('?') ? '&' : '?'}prompt=hello&promptMode=unknown`)
			await expect(page.getByText('Shared prompt mode must be auto or prefill.', { exact: true })).toBeVisible()
			await expect(page).not.toHaveURL(/[?&]prompt=/)
			expect(requests).toBe(0)
		})
	})
}
