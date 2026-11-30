import { expect, test } from './auth'
import { tapOrClick } from './helpers'

/**
 * Smoke: User Menu in the header opens Settings (side/prompt-first).
 * Uses a signed Alice JWT — verified mode (AUTH_JWT_SECRET) has no demo cookie.
 */
test.describe('User Menu and Settings', () => {
	test('avatar menu opens Settings page', async ({ authedPage: page }) => {
		await page.goto('/')
		const menuButton = page.getByRole('button', { name: 'Open user menu' })
		await expect(menuButton).toBeVisible()
		await tapOrClick(page, menuButton)
		const settingsItem = page.getByRole('menuitem', { name: 'Settings' })
		await expect(settingsItem).toBeVisible()
		await settingsItem.click()
		await expect(page).toHaveURL(/\/settings/)
		await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
		await expect(page.getByText('Color scheme')).toBeVisible()
		await page.getByRole('combobox', { name: /color scheme/i }).click()
		await page.getByRole('option', { name: 'Dark' }).click()
		await page.getByRole('button', { name: 'Save preferences' }).click()
		await expect(page.getByText('Preferences saved')).toBeVisible()
	})
})
