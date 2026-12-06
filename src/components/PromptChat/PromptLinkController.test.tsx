import { notifications } from '@mantine/notifications'
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
	useSearch,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PromptChatProvider, usePromptChat } from '@/components/PromptChat/PromptChatContext'
import { PromptLinkController, RoutePromptLinkController } from '@/components/PromptChat/PromptLinkController'
import { validatePromptLinkSearch } from '@/services/schemas/promptLink'
import { buildPromptLink } from '@/utils/promptLink'

interface HarnessProps {
	available: boolean
	busy: boolean
	draft: string
	live: boolean
	showConversation: boolean
	sendMessage: (text: string) => void
	onOpen: () => void
}

function LiveChat() {
	const chat = usePromptChat()
	const link = useSearch({ from: '__root__' })
	return (
		<>
			{link.prompt !== undefined || link.promptLinkError ? (
				<RoutePromptLinkController key={JSON.stringify(link)} link={link} />
			) : null}
			<output>
				{chat.messages
					.flatMap((message) => message.parts.flatMap((part) => (part.type === 'text' ? [part.content] : [])))
					.join('|')}
				{chat.error?.message}
			</output>
		</>
	)
}

function Harness({ available, busy, draft, live, showConversation, sendMessage, onOpen }: HarnessProps) {
	const link = useSearch({ from: '__root__' })
	const [isLoading, setLoading] = useState(busy)
	const [input, setInput] = useState(draft)
	if (live)
		return (
			<PromptChatProvider>
				<LiveChat />
			</PromptChatProvider>
		)
	return (
		<>
			{link.prompt !== undefined || link.promptLinkError ? (
				<PromptLinkController
					key={JSON.stringify(link)}
					link={link}
					chat={available ? { input, setInput, isLoading, sendSharedPrompt: sendMessage } : undefined}
					onOpen={onOpen}
					showConversation={showConversation}
				/>
			) : null}
			<input aria-label="Draft" value={input} readOnly />
			<button type="button" onClick={() => setLoading(false)}>
				Finish current turn
			</button>
		</>
	)
}

beforeEach(() => {
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
		window.setTimeout(() => callback(performance.now()), 0),
	)
	vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
	vi.spyOn(notifications, 'show').mockReturnValue('notification')
})

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

async function setup({
	entry = '/tasks?status=done&prompt=Show+tasks#details',
	available = true,
	busy = false,
	draft = '',
	live = false,
	showConversation = false,
} = {}) {
	const sendMessage = vi.fn()
	const onOpen = vi.fn()
	const root = createRootRoute({
		validateSearch: validatePromptLinkSearch,
		component: () => (
			<Harness
				available={available}
				busy={busy}
				draft={draft}
				live={live}
				showConversation={showConversation}
				sendMessage={sendMessage}
				onOpen={onOpen}
			/>
		),
	})
	const tasks = createRoute({ getParentRoute: () => root, path: 'tasks' })
	const home = createRoute({ getParentRoute: () => root, path: '/' })
	const router = createRouter({
		routeTree: root.addChildren([tasks, home]),
		history: createMemoryHistory({ initialEntries: [entry] }),
	})
	await act(async () => {
		render(
			<StrictMode>
				<RouterProvider router={router} />
			</StrictMode>,
		)
		await router.load()
	})
	return { router, sendMessage, onOpen }
}

describe('PromptLinkController', () => {
	it('sends once under StrictMode, preserves page state, and permits a deliberate later opening', async () => {
		const { router, sendMessage, onOpen } = await setup()
		await waitFor(() => expect(router.state.location.search.prompt).toBeUndefined())
		expect(sendMessage).toHaveBeenCalledExactlyOnceWith('Show tasks')
		expect(onOpen).toHaveBeenCalledTimes(1)
		expect(router.state.location.pathname).toBe('/tasks')
		expect(router.state.location.search).toEqual({ status: 'done' })
		expect(router.state.location.hash).toBe('details')
		await act(async () => {
			await router.invalidate()
		})
		expect(sendMessage).toHaveBeenCalledTimes(1)
		await act(async () => {
			await router.navigate({ to: '/tasks', search: { prompt: 'Show tasks' } })
		})
		await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(2))
	})

	it('waits while busy and submits the latest link, not stale work', async () => {
		const { router, sendMessage } = await setup({ busy: true })
		expect(sendMessage).not.toHaveBeenCalled()
		expect(router.state.location.search.prompt).toBe('Show tasks')
		await act(async () => {
			await router.navigate({ to: '/tasks', search: { prompt: 'Latest prompt' } })
		})
		fireEvent.click(screen.getByRole('button', { name: 'Finish current turn' }))
		await waitFor(() => expect(sendMessage).toHaveBeenCalledExactlyOnceWith('Latest prompt'))
	})

	it('does not send a busy link after navigation cancels it', async () => {
		const { router, sendMessage } = await setup({ busy: true })
		await act(async () => {
			await router.navigate({ to: '/tasks', search: {} })
		})
		fireEvent.click(screen.getByRole('button', { name: 'Finish current turn' }))
		expect(sendMessage).not.toHaveBeenCalled()
	})

	it('cancels an already scheduled kickoff when the URL instruction disappears', async () => {
		const frames = new Map<number, FrameRequestCallback>()
		let id = 0
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			frames.set(++id, callback)
			return id
		})
		vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame))
		const { router, sendMessage } = await setup()
		expect(frames.size).toBe(1)
		await act(async () => {
			await router.navigate({ to: '/tasks', search: {} })
		})
		expect(frames.size).toBe(0)
		expect(sendMessage).not.toHaveBeenCalled()
	})

	it.each(['', 'My unsent draft'])('prefills without sending or destroying draft %j', async (draft) => {
		const { router, sendMessage } = await setup({
			entry: '/tasks?prompt=Shared+text&promptMode=prefill',
			draft,
			busy: true,
		})
		await waitFor(() => expect(router.state.location.search.prompt).toBeUndefined())
		expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveProperty('value', draft || 'Shared text')
		expect(sendMessage).not.toHaveBeenCalled()
		if (draft) expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({ color: 'yellow' }))
	})

	it.each([
		{ available: false, entry: '/tasks?status=done&prompt=Show+tasks' },
		{ available: true, entry: '/tasks?status=done&promptMode=unknown&prompt=Show+tasks' },
	])('reports unavailable or invalid links and removes only transport', async (options) => {
		const { router, sendMessage } = await setup(options)
		await waitFor(() => expect(router.state.location.search).toEqual({ status: 'done' }))
		expect(sendMessage).not.toHaveBeenCalled()
		expect(notifications.show).toHaveBeenCalledWith(expect.objectContaining({ color: 'red' }))
	})

	it('shows the prompt-first conversation after dispatch', async () => {
		const { router, sendMessage } = await setup({ showConversation: true })
		await waitFor(() => expect(router.state.location.pathname).toBe('/'))
		expect(sendMessage).toHaveBeenCalledExactlyOnceWith('Show tasks')
		expect(router.state.location.search.prompt).toBeUndefined()
	})

	it('delivers to the real chat client through StrictMode rather than merely calling a callback', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValue(
					new Response(
						[
							'data: {"type":"RUN_STARTED","runId":"r1"}\n\n',
							'data: {"type":"TEXT_MESSAGE_START","messageId":"a1","role":"assistant"}\n\n',
							'data: {"type":"TEXT_MESSAGE_CONTENT","messageId":"a1","delta":"Received"}\n\n',
							'data: {"type":"TEXT_MESSAGE_END","messageId":"a1"}\n\n',
							'data: {"type":"RUN_FINISHED","runId":"r1","finishReason":"stop"}\n\n',
						].join(''),
						{ headers: { 'content-type': 'text/event-stream' } },
					),
				),
		)
		const url = new URL(buildPromptLink('http://localhost/tasks', 'Live client prompt'))
		const { router } = await setup({ entry: `${url.pathname}${url.search}`, live: true })
		await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Received'))
		expect(screen.getByRole('status').textContent).toContain('Live client prompt')
		expect(fetch).toHaveBeenCalledTimes(1)
		const request = vi.mocked(fetch).mock.calls[0]
		expect(JSON.parse(String(request?.[1]?.body)).forwardedProps.sharedPromptAutoRun).toBe(true)
		expect(router.state.location.search.prompt).toBeUndefined()
	})

	it('surfaces a failed automatic turn without retrying it', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response('data: {"type":"RUN_ERROR","runId":"r1","message":"Failed shared prompt"}\n\n', {
					headers: { 'content-type': 'text/event-stream' },
				}),
			),
		)
		const { router } = await setup({ live: true })
		await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Failed shared prompt'))
		await act(async () => {
			await router.invalidate()
		})
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(router.state.location.search.prompt).toBeUndefined()
	})
})
