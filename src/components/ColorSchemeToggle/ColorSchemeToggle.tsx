import { ActionIcon, Tooltip, useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { Moon, Sun } from 'lucide-react'

/** Stable Tooltip events — omit touch so the trigger is not remounted on phones. */
const TOOLTIP_EVENTS = { hover: true, focus: true, touch: false } as const

/** Header/shell control that toggles Mantine light/dark and exposes a stable aria-label. */
export function ColorSchemeToggle() {
	const { toggleColorScheme } = useMantineColorScheme()
	const scheme = useComputedColorScheme('light')
	const nextLabel = `Switch to ${scheme === 'dark' ? 'light' : 'dark'} mode`

	return (
		<Tooltip label={nextLabel} events={TOOLTIP_EVENTS}>
			<ActionIcon type="button" variant="subtle" onClick={toggleColorScheme} size="lg" aria-label={nextLabel}>
				{scheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
			</ActionIcon>
		</Tooltip>
	)
}
