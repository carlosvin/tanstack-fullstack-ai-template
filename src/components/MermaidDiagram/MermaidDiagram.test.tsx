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

const siteConfig = {
	startOnLoad: false,
	securityLevel: 'strict',
	imageLabels: false,
}

async function renderDiagram(source: string, colorScheme: 'light' | 'dark' = 'light') {
	const { MermaidDiagram } = await import('@/components/MermaidDiagram/MermaidDiagram')
	return render(
		<MantineProvider defaultColorScheme={colorScheme}>
			<MermaidDiagram source={source} />
		</MantineProvider>,
	)
}

describe('MermaidDiagram', () => {
	beforeEach(() => {
		vi.resetModules()
		renderMermaid.mockClear()
		initializeMermaid.mockClear()
		renderMermaid.mockResolvedValue({
			svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>ok</text></svg>',
		})
	})

	it('initializes once with strict site config and renders the light theme', async () => {
		await renderDiagram('flowchart LR\nA["Pending"] --> B')
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(initializeMermaid).toHaveBeenCalledTimes(1)
		expect(initializeMermaid).toHaveBeenCalledWith(siteConfig)
		expect(renderMermaid).toHaveBeenCalledWith(expect.stringMatching(/^mmd-/), 'flowchart LR\nA["Pending"] --> B', {
			config: { theme: 'default' },
		})
	})

	it('passes the dark theme on render without putting theme on initialize', async () => {
		await renderDiagram('flowchart LR\nA-->B', 'dark')
		await waitFor(() => {
			expect(screen.getByTestId('mermaid-diagram').querySelector('svg')).toBeTruthy()
		})
		expect(initializeMermaid).toHaveBeenCalledWith(siteConfig)
		expect(renderMermaid).toHaveBeenCalledWith(expect.stringMatching(/^mmd-/), 'flowchart LR\nA-->B', {
			config: { theme: 'dark' },
		})
	})

	it('reuses one site initialize across two diagrams', async () => {
		await renderDiagram('flowchart LR\nA-->B')
		await renderDiagram('flowchart LR\nC-->D')
		await waitFor(() => {
			expect(screen.getAllByTestId('mermaid-diagram').every((node) => node.querySelector('svg'))).toBe(true)
		})
		expect(initializeMermaid).toHaveBeenCalledTimes(1)
		expect(renderMermaid).toHaveBeenCalledTimes(2)
	})

	it('falls back when the source is not a diagram', async () => {
		await renderDiagram('not a diagram')
		expect(await screen.findByText('This diagram could not be drawn.')).toBeTruthy()
		expect(screen.getByText('not a diagram')).toBeTruthy()
		expect(screen.getByTestId('mermaid-diagram').hidden).toBe(true)
		expect(renderMermaid).not.toHaveBeenCalled()
	})

	it('recovers when a later source becomes valid', async () => {
		const { MermaidDiagram } = await import('@/components/MermaidDiagram/MermaidDiagram')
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
