import { ActionIcon, Badge, Group, Menu, Paper, Text, ThemeIcon } from '@mantine/core'
import type { UIMessage } from '@tanstack/ai-react'
import { Bot, Share2 } from 'lucide-react'
import { isValidElement, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MermaidDiagram } from '@/components/MermaidDiagram/MermaidDiagram'
import { MarkdownLink } from '@/components/PromptChat/MarkdownLink'
import styles from '@/components/PromptChat/PromptChat.module.css'
import { getToolLabel } from '@/components/PromptChat/toolLabels'
import { isClosedMermaidFence } from '@/utils/mermaidSource'
import { copyPromptLink } from '@/utils/promptLink'

type MarkdownLinkComponent = React.ComponentType<{ href?: string; children?: React.ReactNode }>

function MarkdownPre({ children, markdown }: { children?: ReactNode; markdown: string }) {
	const child = Array.isArray(children) ? children[0] : children
	if (
		isValidElement<{ className?: string; children?: ReactNode }>(child) &&
		typeof child.props.className === 'string' &&
		child.props.className.includes('language-mermaid')
	) {
		const source = String(child.props.children ?? '').replace(/\n$/, '')
		// Shared markdown: only closed fences become diagrams (skip streaming / truncated fences).
		if (isClosedMermaidFence(markdown, source)) {
			return <MermaidDiagram source={source} />
		}
	}
	return <pre>{children}</pre>
}
export function MessageBubble({
	message,
	markdownLinkComponent,
	shareable = false,
}: {
	message: UIMessage
	markdownLinkComponent?: MarkdownLinkComponent
	shareable?: boolean
}) {
	const isUser = message.role === 'user'

	const textParts: string[] = []
	const toolCallNames: string[] = []

	for (const part of message.parts) {
		if (part.type === 'text') {
			textParts.push(part.content)
		} else if (part.type === 'tool-call') {
			toolCallNames.push(part.name)
		}
	}

	const textContent = textParts.join('')
	if (!isUser && !textContent && toolCallNames.length === 0) return null

	return (
		<div className={isUser ? styles.userMessage : styles.assistantMessage}>
			{!isUser && (
				<ThemeIcon size="sm" variant="light" radius="xl" mb={4}>
					<Bot size={14} />
				</ThemeIcon>
			)}
			{toolCallNames.length > 0 && (
				<Group gap={4} mb={4}>
					{toolCallNames.map((name, i) => (
						<Badge key={`${message.id}-${name}-${String(i)}`} size="xs" variant="light" tt="none">
							{getToolLabel(name)}
						</Badge>
					))}
				</Group>
			)}
			{textContent && (
				<Paper
					p="sm"
					radius="md"
					bg={isUser ? 'var(--mantine-primary-color-filled)' : 'var(--mantine-color-default)'}
					c={isUser ? 'white' : undefined}
				>
					{isUser ? (
						<Group gap="xs" align="flex-start" wrap="nowrap">
							<Text size="sm" flex={1} miw={0} className={styles.promptText}>
								{textContent}
							</Text>
							{shareable ? (
								<Menu position="bottom-end">
									<Menu.Target>
										<ActionIcon variant="transparent" color="white" size={44} aria-label="Share prompt">
											<Share2 size={16} />
										</ActionIcon>
									</Menu.Target>
									<Menu.Dropdown>
										<Menu.Item onClick={() => void copyPromptLink(textContent, 'auto')}>
											Copy auto-run prompt link
										</Menu.Item>
										<Menu.Item onClick={() => void copyPromptLink(textContent, 'prefill')}>
											Copy prefill prompt link
										</Menu.Item>
									</Menu.Dropdown>
								</Menu>
							) : null}
						</Group>
					) : (
						<div className={styles.markdown}>
							<Markdown
								remarkPlugins={[remarkGfm]}
								components={{
									a: markdownLinkComponent ?? MarkdownLink,
									pre: ({ children }) => <MarkdownPre markdown={textContent}>{children}</MarkdownPre>,
								}}
							>
								{textContent}
							</Markdown>
						</div>
					)}
				</Paper>
			)}
		</div>
	)
}
