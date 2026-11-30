import { ActionIcon, Burger, Group, Text, Tooltip, useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { CheckSquare, MessageCircle, Moon, Sun } from 'lucide-react'
import { Link } from '@/components/Link/Link'
import { UserMenu } from '@/components/UserMenu/UserMenu'
import type { CurrentUser } from '@/services/schemas/schemas'
import type { AppMeta, PromptConcept } from '@/services/schemas/shellSession'

/** Stable Tooltip events — avoid remounting the trigger on every header render. */
const THEME_TOOLTIP_EVENTS = { hover: true, focus: true, touch: false } as const

interface HeaderProps {
	navOpened: boolean
	onToggleNav: () => void
	onNavigate?: () => void
	appMeta: AppMeta
	currentUser?: CurrentUser
	aiAvailable?: boolean
	promptConcept?: PromptConcept
	onOpenChat?: () => void
}

export function Header({
	navOpened,
	onToggleNav,
	onNavigate,
	appMeta,
	currentUser,
	aiAvailable = false,
	promptConcept = 'side',
	onOpenChat,
}: HeaderProps) {
	const showSideChatControl = aiAvailable && promptConcept === 'side'
	const { toggleColorScheme } = useMantineColorScheme()
	const computedColorScheme = useComputedColorScheme('light')

	return (
		<Group h="100%" px="md" justify="space-between" wrap="nowrap">
			<Group gap="sm" wrap="nowrap" miw={0} flex={1}>
				<Burger
					opened={navOpened}
					onClick={onToggleNav}
					hiddenFrom="sm"
					size="sm"
					aria-label="Toggle navigation"
					aria-expanded={navOpened}
				/>
				<Link to="/" onClick={onNavigate} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
					<Tooltip label={`${appMeta.name} v${appMeta.version}`}>
						<Group gap="xs" wrap="nowrap" miw={0}>
							<CheckSquare size={20} />
							<Text fw={700} size="lg" truncate>
								{appMeta.name}
							</Text>
						</Group>
					</Tooltip>
				</Link>
			</Group>

			<Group gap="xs" wrap="nowrap">
				<Tooltip
					label={`Switch to ${computedColorScheme === 'dark' ? 'light' : 'dark'} mode`}
					events={THEME_TOOLTIP_EVENTS}
				>
					<ActionIcon
						type="button"
						variant="subtle"
						onClick={toggleColorScheme}
						size="lg"
						aria-label={`Switch to ${computedColorScheme === 'dark' ? 'light' : 'dark'} mode`}
					>
						{computedColorScheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
					</ActionIcon>
				</Tooltip>

				{showSideChatControl ? (
					<Tooltip label="Ask AI">
						<ActionIcon
							type="button"
							variant="light"
							size="lg"
							onClick={() => onOpenChat?.()}
							aria-label="Open AI chat"
						>
							<MessageCircle size={18} />
						</ActionIcon>
					</Tooltip>
				) : null}

				{currentUser ? <UserMenu currentUser={currentUser} /> : null}
			</Group>
		</Group>
	)
}
