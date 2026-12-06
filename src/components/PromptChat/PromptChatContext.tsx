import { clientTools, createChatClientOptions } from '@tanstack/ai-client'
import type { UIMessage } from '@tanstack/ai-react'
import { fetchServerSentEvents, useChat } from '@tanstack/ai-react'
import { useRouter } from '@tanstack/react-router'
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { type OpenedDetail, useInlineDetailViews } from '@/components/AgenticShell/AgenticThread'
import { invalidateRouterToolDef, navigateToolDef } from '@/services/ai/tools'
import type { BrowserContext } from '@/services/schemas/schemas'
import { captureBrowserContext } from '@/utils/browserContext'
import { toInternalRouterLinkTarget } from '@/utils/internalLinks'
import { useCalendarToday } from '@/utils/useCalendarToday'

export interface PromptChatContextValue {
	messages: readonly UIMessage[]
	isLoading: boolean
	error: Error | null
	input: string
	setInput: (value: string) => void
	sendMessage: (text: string) => void
	sendSharedPrompt: (text: string) => void
	handleSubmit: () => void
	handleKeyDown: (e: React.KeyboardEvent) => void
	stop: () => void
	clear: () => void
	/** Inline A2UI detail views opened from cards; survives route remounts with this provider. */
	opened: OpenedDetail[]
	handlePrompt: (text: string) => void
	today: string
}

const PromptChatContext = createContext<PromptChatContextValue | null>(null)

export function usePromptChat(): PromptChatContextValue {
	const ctx = useContext(PromptChatContext)
	if (!ctx) {
		throw new Error('usePromptChat must be used within PromptChatProvider')
	}
	return ctx
}

export function PromptChatProvider({ children }: { children: ReactNode }) {
	const [input, setInput] = useState('')
	const [threadId, setThreadId] = useState(() => crypto.randomUUID())
	const router = useRouter()
	const today = useCalendarToday()

	const navigateClient = navigateToolDef.client((args) => {
		const path = args.to.startsWith('/') ? args.to : `/${args.to}`
		const params = new URLSearchParams()
		if (args.search) {
			for (const [key, value] of Object.entries(args.search)) {
				if (value !== undefined) params.set(key, value)
			}
		}
		const query = params.toString()
		const href = query ? `${path}?${query}` : path
		const linkTarget = toInternalRouterLinkTarget(href)
		if (!linkTarget) return { success: false }
		router.navigate({
			to: linkTarget.to,
			...(linkTarget.params ? { params: linkTarget.params } : {}),
			...(linkTarget.search ? { search: linkTarget.search } : {}),
		})
		return { success: true }
	})

	const invalidateClient = invalidateRouterToolDef.client(() => {
		router.invalidate()
		return { success: true }
	})

	const tools = clientTools(navigateClient, invalidateClient)

	const browserContextRef = useRef<BrowserContext | null>(null)
	const sharedPromptAutoRunRef = useRef(false)

	const connection = useMemo(
		() =>
			fetchServerSentEvents('/api/chat', () => ({
				body: {
					browserContext: browserContextRef.current ?? captureBrowserContext(),
					sharedPromptAutoRun: sharedPromptAutoRunRef.current,
				},
			})),
		[],
	)

	const chatOptions = createChatClientOptions({ connection, tools, threadId })

	const { messages, sendMessage, isLoading, error, clear: clearChat, stop } = useChat(chatOptions)

	const clear = useCallback(() => {
		clearChat()
		setThreadId(crypto.randomUUID())
	}, [clearChat])

	const handleSubmit = useCallback(() => {
		if (!input.trim() || isLoading) return
		browserContextRef.current = captureBrowserContext()
		void sendMessage(input).finally(() => {
			browserContextRef.current = null
			sharedPromptAutoRunRef.current = false
		})
		setInput('')
	}, [input, isLoading, sendMessage])

	const sendPrompt = useCallback(
		(text: string, fromSharedLink = false) => {
			if (!text.trim() || isLoading) return
			browserContextRef.current = captureBrowserContext()
			sharedPromptAutoRunRef.current = fromSharedLink
			void sendMessage(text).finally(() => {
				browserContextRef.current = null
				sharedPromptAutoRunRef.current = false
			})
		},
		[isLoading, sendMessage],
	)
	const sendSharedPrompt = useCallback((text: string) => sendPrompt(text, true), [sendPrompt])

	// Keep opened details on the root-mounted provider so prompt-first ChatThread remounts
	// (navigating away from `/` and back) do not discard them while messages survive.
	const { opened, handlePrompt } = useInlineDetailViews(messages, sendPrompt, today)

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent) => {
			if (e.key === 'Enter' && !e.shiftKey) {
				e.preventDefault()
				handleSubmit()
			}
		},
		[handleSubmit],
	)

	const value = useMemo<PromptChatContextValue>(
		() => ({
			messages,
			isLoading,
			error: error ?? null,
			input,
			setInput,
			sendMessage: sendPrompt,
			sendSharedPrompt,
			handleSubmit,
			handleKeyDown,
			stop,
			clear,
			opened,
			handlePrompt,
			today,
		}),
		[
			messages,
			isLoading,
			error,
			input,
			sendPrompt,
			sendSharedPrompt,
			handleSubmit,
			handleKeyDown,
			stop,
			clear,
			opened,
			handlePrompt,
			today,
		],
	)

	return <PromptChatContext.Provider value={value}>{children}</PromptChatContext.Provider>
}
