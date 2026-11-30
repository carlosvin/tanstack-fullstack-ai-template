import { test as base, devices, expect } from '@playwright/test'
import { ALICE_JWT } from './auth'
import { expectThemeToggleSticks, tapOrClick } from './helpers'

/**
 * Mobile chrome regressions shared by side / prompt-first shells:
 * - burger opens the side nav
 * - header theme toggle sticks (PreferredColorScheme must not reset it)
 */
const test = base.extend({
	context: async ({ browser }, use) => {
		const context = await browser.newContext({
			...devices['iPhone 13'],
			extraHTTPHeaders: { Authorization: `Bearer ${ALICE_JWT}` },
		})
		await use(context)
		await context.close()
	},
	page: async ({ context }, use) => {
		const page = await context.newPage()
		await use(page)
	},
})

test.describe('Mobile shell chrome', () => {
	test('burger opens the side navigation', async ({ page }) => {
		await page.goto('/')
		const burger = page.getByRole('button', { name: 'Toggle navigation' })
		await expect(burger).toBeVisible()
		await expect(burger).toHaveAttribute('aria-expanded', 'false')

		const navbar = page.locator('.mantine-AppShell-navbar')
		await expect.poll(async () => (await navbar.boundingBox())?.x ?? 0).toBeLessThan(0)

		await tapOrClick(burger)
		await expect(burger).toHaveAttribute('aria-expanded', 'true')
		await expect.poll(async () => (await navbar.boundingBox())?.x ?? -1).toBeGreaterThanOrEqual(0)
		await expect(navbar.getByRole('link', { name: /tasks/i })).toBeVisible()
	})

	test('theme toggle switches and keeps the color scheme', async ({ page }) => {
		await page.goto('/')
		await expectThemeToggleSticks(page, { toggleBack: true })
	})
})
