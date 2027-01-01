import { MantineProvider } from '@mantine/core'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const renderMermaid = vi.hoisted(() =>
	vi.fn(async () => ({
		svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>ok</text></svg>',
	})),
)
const initializeMermaid = vi.hoisted(() => vi.fn())

vi.mock('mermaid', () => ({
	default: {
		initialize: initializeMermaid,
		render: renderMermaid,
	},
}))

import { MermaidDiagram } from '@/components/MermaidDiagram/MermaidDiagram'

describe('MermaidDiagram', () => {
	beforeEach(() => {
		renderMermaid.mockClear()
		initializeMermaid.mockClear()
		renderMermaid.mockResolvedValue({
			svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>ok</text></svg>',
		})
	})

	it('renders a sanitized diagram into the host', async () => {
		render(
			<MantineProvider>
				<MermaidDiagram source={'flowchart LR\nA["Pending"] --> B'} />
			</MantineProvider>,
		)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(initializeMermaid).toHaveBeenCalledWith({
			startOnLoad: false,
			securityLevel: 'strict',
			imageLabels: false,
			theme: 'default',
		})
		expect(renderMermaid).toHaveBeenCalledWith(expect.stringMatching(/^mmd-/), 'flowchart LR\nA["Pending"] --> B', {
			config: {
				startOnLoad: false,
				securityLevel: 'strict',
				imageLabels: false,
				theme: 'default',
			},
		})
	})

	it('passes the dark theme on initialize and render', async () => {
		render(
			<MantineProvider defaultColorScheme="dark">
				<MermaidDiagram source={'flowchart LR\nA-->B'} />
			</MantineProvider>,
		)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(initializeMermaid).toHaveBeenCalledWith(
			expect.objectContaining({
				securityLevel: 'strict',
				imageLabels: false,
				theme: 'dark',
			}),
		)
		expect(renderMermaid).toHaveBeenCalledWith(
			expect.stringMatching(/^mmd-/),
			'flowchart LR\nA-->B',
			expect.objectContaining({
				config: expect.objectContaining({
					securityLevel: 'strict',
					imageLabels: false,
					theme: 'dark',
				}),
			}),
		)
	})

	it('falls back when the source is not a diagram', async () => {
		render(
			<MantineProvider>
				<MermaidDiagram source="not a diagram" />
			</MantineProvider>,
		)
		expect(await screen.findByText('This diagram could not be drawn.')).toBeTruthy()
		expect(screen.getByText('not a diagram')).toBeTruthy()
		expect(screen.getByTestId('mermaid-diagram').hidden).toBe(true)
		expect(renderMermaid).not.toHaveBeenCalled()
	})

	it('recovers when a later source becomes valid', async () => {
		const { rerender } = render(
			<MantineProvider>
				<MermaidDiagram source="not a diagram" />
			</MantineProvider>,
		)
		expect(await screen.findByText('This diagram could not be drawn.')).toBeTruthy()

		rerender(
			<MantineProvider>
				<MermaidDiagram source={'flowchart LR\nA-->B'} />
			</MantineProvider>,
		)
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(screen.queryByText('This diagram could not be drawn.')).toBeNull()
	})
})
