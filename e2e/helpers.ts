import type { Locator, Page } from '@playwright/test'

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
 * Activate a header control with a real input sequence.
 * Touch contexts (`hasTouch`, e.g. iPhone projects) use `locator.tap()` so the
 * touch/outside-click path under test is exercised; desktop uses `locator.click()`.
 */
export async function tapOrClick(_page: Page, locator: Locator) {
	try {
		await locator.tap()
	} catch {
		await locator.click()
	}
}
