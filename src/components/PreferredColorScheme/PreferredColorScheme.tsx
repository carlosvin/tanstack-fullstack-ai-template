import { useMantineColorScheme } from '@mantine/core'
import { useEffect, useRef } from 'react'

export type PreferredTheme = 'light' | 'dark' | 'auto'

/**
 * Module-level last applied preference so a remount (Strict Mode, loader
 * refresh) does not call `setColorScheme('auto')` again and wipe a header
 * `toggleColorScheme` the user just made.
 */
let lastAppliedPreference: PreferredTheme | null = null

/**
 * Applies the signed-in profile's saved theme into Mantine whenever the
 * preference from loader data changes (initial load, router invalidate after
 * Settings / AI preference tools).
 *
 * Mantine's `setColorScheme` is intentionally not referentially stable. Only
 * re-apply when the preference value itself changes so header
 * `toggleColorScheme` is not immediately overwritten on the next paint.
 */
export function PreferredColorScheme({ theme }: { theme?: PreferredTheme | null }) {
	const { setColorScheme } = useMantineColorScheme()
	const next = theme ?? 'auto'
	const setColorSchemeRef = useRef(setColorScheme)
	setColorSchemeRef.current = setColorScheme

	useEffect(() => {
		if (lastAppliedPreference === next) return
		lastAppliedPreference = next
		setColorSchemeRef.current(next)
	}, [next])

	return null
}

/** Test-only: reset module state between Vitest cases. */
export function resetPreferredColorSchemeForTests() {
	lastAppliedPreference = null
}
