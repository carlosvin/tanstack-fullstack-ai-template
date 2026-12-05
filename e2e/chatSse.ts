import type { Page } from '@playwright/test'

/** One AG-UI SSE `data:` line. */
export function sseEvent(chunk: Record<string, unknown>): string {
	return `data: ${JSON.stringify({ timestamp: Date.now(), ...chunk })}\n\n`
}

/** Text-only assistant stream. */
export function assistantSse(text: string, runId = 'run-1', messageId = 'a1'): string {
	return [
		sseEvent({ type: 'RUN_STARTED', runId }),
		sseEvent({ type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' }),
		sseEvent({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text }),
		sseEvent({ type: 'TEXT_MESSAGE_END', messageId }),
		sseEvent({ type: 'RUN_FINISHED', runId, finishReason: 'stop' }),
	].join('')
}

/** Stream that ends with RUN_ERROR. */
export function errorSse(message: string, runId = 'run-err'): string {
	return [
		sseEvent({ type: 'RUN_STARTED', runId }),
		sseEvent({ type: 'RUN_ERROR', runId, message, code: 'invalid_api_key' }),
	].join('')
}

/** Tool-call + result + assistant text stream. */
export function toolCallSse(options: {
	runId: string
	toolCallId: string
	toolCallName: string
	messageId: string
	args?: string
	result: unknown
	text: string
}): string {
	const { runId, toolCallId, toolCallName, messageId, args = '{}', result, text } = options
	return [
		sseEvent({ type: 'RUN_STARTED', runId }),
		sseEvent({ type: 'TOOL_CALL_START', toolCallId, toolCallName, parentMessageId: messageId }),
		sseEvent({ type: 'TOOL_CALL_ARGS', toolCallId, delta: args }),
		sseEvent({ type: 'TOOL_CALL_END', toolCallId }),
		sseEvent({
			type: 'TOOL_CALL_RESULT',
			messageId,
			toolCallId,
			content: typeof result === 'string' ? result : JSON.stringify(result),
			role: 'tool',
		}),
		sseEvent({ type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' }),
		sseEvent({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text }),
		sseEvent({ type: 'TEXT_MESSAGE_END', messageId }),
		sseEvent({ type: 'RUN_FINISHED', runId, finishReason: 'stop' }),
	].join('')
}

type ChatBody = string | (() => string)

/** Mock GET availability + POST SSE bodies (fixed or sequenced). */
export async function mockChatSse(page: Page, body: ChatBody) {
	await page.route('**/api/chat', async (route) => {
		if (route.request().method() === 'GET') {
			await route.fulfill({ json: { available: true } })
			return
		}
		const next = typeof body === 'function' ? body() : body
		await route.fulfill({
			status: 200,
			headers: {
				'content-type': 'text/event-stream',
				'cache-control': 'no-cache',
				connection: 'keep-alive',
			},
			body: next,
		})
	})
}
