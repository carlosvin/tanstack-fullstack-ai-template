import { useMantineColorScheme } from '@mantine/core'
import { useEffect } from 'react'

export type PreferredTheme = 'light' | 'dark' | 'auto'

/**
 * Last applied preference across remounts (Strict Mode, loader refresh) so we
 * do not re-call `setColorScheme` and wipe a header `toggleColorScheme`.
 */
let lastAppliedPreference: PreferredTheme | null = null

/**
 * Applies the signed-in profile's saved theme when loader preference changes.
 * Skips re-apply when the value is unchanged — Mantine's `setColorScheme` is
 * not referentially stable, so identity churn must not reset a user toggle.
 */
export function PreferredColorScheme({ theme }: { theme?: PreferredTheme | null }) {
	const { setColorScheme } = useMantineColorScheme()
	const next = theme ?? 'auto'

	useEffect(() => {
		if (lastAppliedPreference === next) return
		lastAppliedPreference = next
		setColorScheme(next)
	}, [next, setColorScheme])

	return null
}

/** Test-only: reset module state between Vitest cases. */
export function resetPreferredColorSchemeForTests() {
	lastAppliedPreference = null
}
