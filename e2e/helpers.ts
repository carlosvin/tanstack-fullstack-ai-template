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
 * Fire a single DOM click on the element. Prefer this for Mantine Menu targets,
 * the mobile AppShell burger, and the theme ActionIcon: Playwright's
 * `locator.click()` / `touchscreen.tap()` on `hasTouch` devices can synthesize
 * touch+click and toggle those widgets open then closed (or flip theme twice).
 */
export async function tapOrClick(_page: Page, locator: Locator) {
	await locator.evaluate((el: HTMLElement) => {
		el.click()
	})
}
