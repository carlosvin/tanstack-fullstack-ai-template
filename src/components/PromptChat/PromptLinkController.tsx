import { notifications } from '@mantine/notifications'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useAgenticChat } from '@/components/AgenticChat/AgenticChatContext'
import { type PromptChatContextValue, usePromptChat } from '@/components/PromptChat/PromptChatContext'
import type { PromptLinkState } from '@/services/schemas/promptLink'

type Chat = Pick<PromptChatContextValue, 'input' | 'setInput' | 'sendSharedPrompt' | 'isLoading'>

interface PromptLinkControllerProps {
	link: PromptLinkState
	chat?: Chat
	onOpen?: () => void
	showConversation?: boolean
}

export function PromptLinkController({ link, chat, onOpen, showConversation = false }: PromptLinkControllerProps) {
	const router = useRouter()
	const handled = useRef(false)

	useEffect(() => {
		if (handled.current || (!link.promptLinkError && link.promptMode !== 'prefill' && chat?.isLoading)) return
		const frame = requestAnimationFrame(() => {
			handled.current = true
			let submitted = false
			if (link.promptLinkError || !chat) {
				notifications.show({
					color: 'red',
					message: link.promptLinkError ?? 'Cannot open the shared prompt: AI is not configured.',
				})
			} else if (link.prompt !== undefined) {
				onOpen?.()
				if (link.promptMode === 'prefill') {
					if (chat.input.trim()) {
						notifications.show({
							color: 'yellow',
							message: 'Your draft was kept. Clear it and reopen the prefill link.',
						})
					} else {
						chat.setInput(link.prompt)
					}
				} else {
					chat.sendSharedPrompt(link.prompt)
					submitted = true
				}
			}
			void router
				.navigate({
					to: submitted && showConversation ? '/' : '.',
					search: (prev) => ({ ...prev, prompt: undefined, promptMode: undefined, promptLinkError: undefined }),
					hash: true,
					replace: true,
					resetScroll: false,
				})
				.catch(() => {
					notifications.show({
						color: 'red',
						message: 'Could not remove the shared prompt from the URL. Close this link before refreshing.',
					})
				})
		})
		return () => cancelAnimationFrame(frame)
	}, [link, chat, onOpen, showConversation, router])

	return null
}

export function RoutePromptLinkController(props: Omit<PromptLinkControllerProps, 'chat'>) {
	const chat = usePromptChat()
	return <PromptLinkController {...props} chat={chat} />
}

export function AgenticPromptLinkController(props: Omit<PromptLinkControllerProps, 'chat'>) {
	const chat = useAgenticChat()
	return <PromptLinkController {...props} chat={chat} />
}
