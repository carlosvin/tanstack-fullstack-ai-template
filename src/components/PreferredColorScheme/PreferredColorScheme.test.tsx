import { Button, MantineProvider, useMantineColorScheme } from '@mantine/core'
import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
	PreferredColorScheme,
	type PreferredTheme,
	resetPreferredColorSchemeForTests,
} from '@/components/PreferredColorScheme/PreferredColorScheme'

function SchemeProbe() {
	const { colorScheme, toggleColorScheme } = useMantineColorScheme()
	return (
		<>
			<span data-testid="scheme">{colorScheme}</span>
			<button type="button" onClick={toggleColorScheme}>
				Toggle theme
			</button>
		</>
	)
}

function Harness({ initialTheme = 'auto' as PreferredTheme }) {
	const [theme, setTheme] = useState<PreferredTheme>(initialTheme)
	const [, bump] = useState(0)
	return (
		<MantineProvider defaultColorScheme="auto">
			<PreferredColorScheme theme={theme} />
			<SchemeProbe />
			<Button type="button" onClick={() => bump((n) => n + 1)}>
				Rerender
			</Button>
			<Button type="button" onClick={() => setTheme('dark')}>
				Prefer dark
			</Button>
			<Button type="button" onClick={() => setTheme('light')}>
				Prefer light
			</Button>
		</MantineProvider>
	)
}

describe('PreferredColorScheme', () => {
	beforeEach(() => {
		resetPreferredColorSchemeForTests()
	})

	it('does not reset a header toggle back to the saved preference on re-render', async () => {
		render(<Harness />)

		await act(async () => {
			screen.getByRole('button', { name: 'Toggle theme' }).click()
		})

		const afterToggle = screen.getByTestId('scheme').textContent
		expect(afterToggle === 'light' || afterToggle === 'dark').toBe(true)
		expect(afterToggle).not.toBe('auto')

		await act(async () => {
			screen.getByRole('button', { name: 'Rerender' }).click()
		})

		expect(screen.getByTestId('scheme').textContent).toBe(afterToggle)
	})

	it('applies a new saved preference when loader theme changes', async () => {
		render(<Harness />)

		await act(async () => {
			screen.getByRole('button', { name: 'Prefer dark' }).click()
		})

		expect(screen.getByTestId('scheme').textContent).toBe('dark')

		await act(async () => {
			screen.getByRole('button', { name: 'Prefer light' }).click()
		})

		expect(screen.getByTestId('scheme').textContent).toBe('light')
	})
})
