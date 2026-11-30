import { test as base, devices, expect } from '@playwright/test'
import { ALICE_JWT } from './auth'
import { selectMantineOption, tapOrClick } from './helpers'

/**
 * Agentic mobile chrome (PROMPT_CONCEPT=agentic on :3001):
 * - User Menu opens Settings in a modal
 * - header theme toggle sticks
 *
 * Requires the agentic webServer from playwright.config.ts.
 */
const test = base.extend({
	context: async ({ browser }, use) => {
		const context = await browser.newContext({
			...devices['iPhone 13'],
			baseURL: 'http://localhost:3001',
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

test.describe('Agentic mobile chrome', () => {
	test('user menu opens the Settings modal', async ({ page }) => {
		await page.goto('/')
		await expect(page.getByRole('button', { name: 'Toggle navigation' })).toHaveCount(0)

		const menuButton = page.getByRole('button', { name: 'Open user menu' })
		await expect(menuButton).toBeVisible()
		await tapOrClick(page, menuButton)
		const settingsItem = page.getByRole('menuitem', { name: 'Settings' })
		await expect(settingsItem).toBeVisible()
		await settingsItem.click()

		const dialog = page.getByRole('dialog')
		await expect(dialog).toBeVisible()
		await expect(dialog.getByText('Color scheme')).toBeVisible()
		await selectMantineOption(page, /color scheme/i, 'Dark')
		await dialog.getByRole('button', { name: 'Save preferences' }).click()
		await expect(page.getByText('Preferences saved')).toBeVisible()
		await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
	})

	test('theme toggle switches and keeps the color scheme', async ({ page }) => {
		await page.goto('/')
		const html = page.locator('html')
		const toggle = page.getByRole('button', { name: /switch to (dark|light) mode/i })
		await expect(toggle).toBeVisible()
		await expect.poll(async () => html.getAttribute('data-mantine-color-scheme')).toMatch(/light|dark/)

		const before = await html.getAttribute('data-mantine-color-scheme')
		await tapOrClick(page, toggle)
		await expect.poll(async () => html.getAttribute('data-mantine-color-scheme')).not.toBe(before)

		const afterToggle = await html.getAttribute('data-mantine-color-scheme')
		expect(afterToggle).toBeTruthy()
		await page.waitForTimeout(400)
		await expect(html).toHaveAttribute('data-mantine-color-scheme', afterToggle as string)
	})
})
