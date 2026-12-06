import { defaultStringifySearch } from '@tanstack/react-router'
import { processResponse } from '@/services/api/processResponse'
import { type PromptLinkMode, PromptLinkTextSchema } from '@/services/schemas/promptLink'
import { notifyProcessed } from '@/utils/notifyProcessed'

export function buildPromptLink(currentHref: string, prompt: string, mode: PromptLinkMode = 'auto'): string {
	const result = PromptLinkTextSchema.safeParse(prompt)
	if (!result.success) {
		throw new Error(result.error.issues[0]?.message ?? 'Invalid shared prompt.')
	}
	const url = new URL(currentHref)
	const transport = new URLSearchParams(
		defaultStringifySearch({ prompt: result.data, promptMode: mode === 'prefill' ? mode : undefined }),
	)
	url.searchParams.delete('promptMode')
	for (const [key, value] of transport) url.searchParams.set(key, value)
	return url.toString()
}

export async function copyPromptLink(prompt: string, mode: PromptLinkMode): Promise<void> {
	const result = await processResponse(async () => {
		const href = buildPromptLink(window.location.href, prompt, mode)
		if (!navigator.clipboard?.writeText) {
			throw new Error('Clipboard access is unavailable. Use a secure browser connection and try again.')
		}
		await navigator.clipboard.writeText(href)
	})
	notifyProcessed(result, mode === 'prefill' ? 'Prefill prompt link copied' : 'Auto-run prompt link copied')
}
