import { z } from 'zod'

export const PromptLinkTextSchema = z
	.string({ error: 'A shared prompt must be text.' })
	.refine((text) => text.trim().length > 0, 'A shared prompt cannot be empty.')
	.refine(
		(text) => new URLSearchParams({ prompt: JSON.stringify(text) }).toString().length - 'prompt='.length <= 4_000,
		'This prompt is too long to share. Use at most 4,000 encoded characters.',
	)
	.describe('User prompt text carried by a one-shot shared link')

export const PromptLinkModeSchema = z.enum(['auto', 'prefill'], {
	error: 'Shared prompt mode must be auto or prefill.',
})

export const PromptLinkSearchSchema = z.object({
	prompt: PromptLinkTextSchema.optional(),
	promptMode: PromptLinkModeSchema.optional().describe('Omit to submit automatically; prefill requires Send'),
})

const PromptLinkStateSchema = PromptLinkSearchSchema.extend({
	promptLinkError: z.string().optional(),
})

export type PromptLinkState = z.infer<typeof PromptLinkStateSchema>
export type PromptLinkMode = z.infer<typeof PromptLinkModeSchema>

export function validatePromptLinkSearch(search: unknown): PromptLinkState {
	const result = PromptLinkSearchSchema.safeParse(search)
	if (!result.success) {
		return { promptLinkError: result.error.issues[0]?.message ?? 'Invalid shared prompt link.' }
	}
	if (result.data.promptMode && result.data.prompt === undefined) {
		return { promptLinkError: 'A shared prompt mode requires prompt text.' }
	}
	return result.data
}
