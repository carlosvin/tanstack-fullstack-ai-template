import { describe, expect, it } from 'vitest'
import { isPlausibleMermaidSource, sanitizeMermaidSource } from '@/utils/mermaidSource'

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

	it('accepts flowchart and gantt headers', () => {
		expect(isPlausibleMermaidSource('flowchart LR\nA-->B')).toBe(true)
		expect(isPlausibleMermaidSource('gantt\ntitle Plan\ndateFormat YYYY-MM-DD')).toBe(true)
		expect(isPlausibleMermaidSource('not a diagram')).toBe(false)
		expect(isPlausibleMermaidSource('')).toBe(false)
	})
})
