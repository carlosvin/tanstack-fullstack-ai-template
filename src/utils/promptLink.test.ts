import { defaultParseSearch } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { validatePromptLinkSearch } from '@/services/schemas/promptLink'
import { buildPromptLink } from '@/utils/promptLink'

describe('prompt links', () => {
	it.each(['123', 'true', 'null', '"quoted"', 'Hello & goodbye? #1', 'Line one\nLine two', '你好 👋'])(
		'round-trips %s as user text through the router',
		(prompt) => {
			const url = new URL(
				buildPromptLink('https://app.example/tasks?status=done&selected=%5B%22a%22%5D#details', prompt),
			)
			expect(validatePromptLinkSearch(defaultParseSearch(url.search))).toEqual({ prompt })
			expect(url.pathname).toBe('/tasks')
			expect(url.searchParams.get('status')).toBe('done')
			expect(url.searchParams.get('selected')).toBe('["a"]')
			expect(url.hash).toBe('#details')
		},
	)

	it('replaces prior transport and supports prefill without defaulting all links to it', () => {
		const prefill = new URL(buildPromptLink('https://app.example/?prompt=old', 'New prompt', 'prefill'))
		expect(validatePromptLinkSearch(defaultParseSearch(prefill.search))).toEqual({
			prompt: 'New prompt',
			promptMode: 'prefill',
		})
		const auto = new URL(buildPromptLink(prefill.href, 'Run this'))
		expect(validatePromptLinkSearch(defaultParseSearch(auto.search))).toEqual({ prompt: 'Run this' })
	})

	it('enforces the actual encoded payload boundary, including Unicode expansion', () => {
		expect(() => buildPromptLink('https://app.example/', 'a'.repeat(3994))).not.toThrow()
		expect(() => buildPromptLink('https://app.example/', 'a'.repeat(3995))).toThrow('4,000 encoded')
		expect(() => buildPromptLink('https://app.example/', '!'.repeat(1331))).not.toThrow()
		expect(() => buildPromptLink('https://app.example/', '!'.repeat(1332))).toThrow('4,000 encoded')
		expect(() => buildPromptLink('https://app.example/', '👋'.repeat(333))).toThrow('4,000 encoded')
	})

	it.each([
		{ prompt: '' },
		{ prompt: '   ' },
		{ prompt: 123 },
		{ prompt: ['text'] },
		{ prompt: 'Run this', promptMode: true },
		{ prompt: 'Run this', promptMode: 'unknown' },
		{ promptMode: 'prefill' },
	])('reports invalid transport %j rather than silently dropping it', (search) => {
		expect(validatePromptLinkSearch(search)).toEqual({ promptLinkError: expect.any(String) })
	})
})
