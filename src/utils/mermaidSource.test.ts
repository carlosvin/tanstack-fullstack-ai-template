import { describe, expect, it } from 'vitest'
import { isClosedMermaidFence, isPlausibleMermaidSource, sanitizeMermaidSource } from '@/utils/mermaidSource'

describe('sanitizeMermaidSource', () => {
	it('strips HTML labels, javascript URLs, and click lines', () => {
		const source = [
			'flowchart LR',
			'  A["<b>Pending</b>"] --> B',
			'  click A javascript:alert(1)',
			'  call B "evil"',
		].join('\n')
		const cleaned = sanitizeMermaidSource(source)
		expect(cleaned).toContain('flowchart LR')
		expect(cleaned).toContain('Pending')
		expect(cleaned).not.toContain('<b>')
		expect(cleaned).not.toContain('javascript')
		expect(cleaned).not.toContain('click A')
		expect(cleaned).not.toContain('call B')
	})

	it('preserves Mermaid arrows that look like angle brackets', () => {
		const source = ['flowchart LR', '  A <--> B', '  C <-- D --> E'].join('\n')
		const cleaned = sanitizeMermaidSource(source)
		expect(cleaned).toContain('A <--> B')
		expect(cleaned).toContain('C <-- D --> E')
	})

	it('accepts flowchart and gantt headers', () => {
		expect(isPlausibleMermaidSource('flowchart LR\nA-->B')).toBe(true)
		expect(isPlausibleMermaidSource('gantt\ntitle Plan\ndateFormat YYYY-MM-DD')).toBe(true)
		expect(isPlausibleMermaidSource('not a diagram')).toBe(false)
		expect(isPlausibleMermaidSource('')).toBe(false)
	})
})

describe('isClosedMermaidFence', () => {
	it('accepts a closed fence whose body matches the source', () => {
		const body = 'flowchart LR\nA-->B'
		const markdown = `Here:\n\`\`\`mermaid\n${body}\n\`\`\`\nDone.`
		expect(isClosedMermaidFence(markdown, body)).toBe(true)
	})

	it('rejects an incomplete fence at EOF', () => {
		const body = 'flowchart LR\nA-->B'
		const markdown = `Streaming:\n\`\`\`mermaid\n${body}`
		expect(isClosedMermaidFence(markdown, body)).toBe(false)
	})
})
