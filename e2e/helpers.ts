import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

/** Open a Mantine Select (combobox) by field label and choose an option. */
export async function selectMantineOption(page: Page, fieldLabel: string, optionLabel: string) {
	await page.getByRole('combobox', { name: fieldLabel }).click()
	await page.getByRole('option', { name: optionLabel }).click()
}

/** Confirm a Mantine delete confirmation modal and wait for it to close. */
export async function confirmMantineDelete(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Delete task' })
	await dialog.getByRole('button', { name: 'Delete' }).click()
	await dialog.waitFor({ state: 'hidden' })
}

/**
 * Activate a control with a real input sequence.
 * Touch contexts (`hasTouch`) use `tap()`; desktop falls back to `click()`.
 */
export async function tapOrClick(locator: Locator) {
	try {
		await locator.tap()
	} catch {
		await locator.click()
	}
}

/** Assert the header theme toggle flips the scheme and that it stays flipped. */
export async function expectThemeToggleSticks(page: Page, options?: { toggleBack?: boolean }) {
	const html = page.locator('html')
	const toggle = page.getByRole('button', { name: /switch to (dark|light) mode/i })
	await expect(toggle).toBeVisible()
	await expect.poll(async () => html.getAttribute('data-mantine-color-scheme')).toMatch(/light|dark/)

	const before = await html.getAttribute('data-mantine-color-scheme')
	await tapOrClick(toggle)
	await expect.poll(async () => html.getAttribute('data-mantine-color-scheme')).not.toBe(before)

	const afterToggle = await html.getAttribute('data-mantine-color-scheme')
	expect(afterToggle).toBeTruthy()
	await page.waitForTimeout(400)
	await expect(html).toHaveAttribute('data-mantine-color-scheme', afterToggle as string)

	if (options?.toggleBack) {
		await tapOrClick(toggle)
		await expect.poll(async () => html.getAttribute('data-mantine-color-scheme')).toBe(before)
	}
}
