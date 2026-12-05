import { Anchor, Badge, Container, Group, Paper, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { Bot, Sparkles } from 'lucide-react'
import { Link } from '@/components/Link/Link'
import { usePromptChat } from '@/components/PromptChat/PromptChatContext'
import styles from '@/components/PromptFirstHero/PromptFirstHero.module.css'
import type { Task } from '@/services/schemas/schemas'
import { suggestedPrompts } from '@/utils/suggestedPrompts'

interface PromptFirstHeroProps {
	tasks?: Task[]
	onPrompt?: (text: string) => void
}

export function PromptFirstHero({ tasks, onPrompt }: PromptFirstHeroProps) {
	const { sendMessage } = usePromptChat()

	function handlePrompt(prompt: string) {
		if (onPrompt) {
			onPrompt(prompt)
			return
		}
		sendMessage(prompt)
	}

	return (
		<Container size="sm" py={{ base: 'xl', sm: '3rem' }}>
			<Stack align="center" gap="lg">
				<ThemeIcon size={64} radius="xl" variant="light" color="teal">
					<Bot size={32} />
				</ThemeIcon>

				<Stack align="center" gap="xs">
					<Title order={2} ta="center">
						How can I help you today?
					</Title>
					<Text c="dimmed" ta="center" size="sm" maw={460}>
						Ask for charts, boards, filtered lists, or one task. Interactive views open right here in the conversation.
					</Text>
					{tasks && tasks.length > 0 ? (
						<Badge variant="light" color="teal" size="sm" mt={4}>
							{tasks.length} tasks in workspace
						</Badge>
					) : null}
				</Stack>

				<SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" w="100%" mt="sm">
					{suggestedPrompts.map((prompt) => (
						<Paper
							key={prompt}
							withBorder
							p="md"
							radius="md"
							component="button"
							type="button"
							onClick={() => handlePrompt(prompt)}
							className={styles.starter}
						>
							<Group justify="space-between" align="flex-start" wrap="nowrap">
								<Text size="sm" fw={500}>
									{prompt}
								</Text>
								<Sparkles size={16} className={styles.sparkle} />
							</Group>
						</Paper>
					))}
				</SimpleGrid>

				<Anchor component={Link} to="/tasks" size="xs" c="dimmed" mt="xs">
					Or browse all tasks directly →
				</Anchor>
			</Stack>
		</Container>
	)
}
