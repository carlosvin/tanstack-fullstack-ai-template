import { A2uiMessageProcessor } from '@a2ui-bridge/core'
import { describe, expect, it } from 'vitest'
import { buildCatalogViewMessages } from '@/services/a2ui/catalogViewMessages'
import { promptFromA2uiAction } from '@/services/a2ui/taskViewMessages'

describe('buildCatalogViewMessages', () => {
	it('builds sealed chart and KPI surfaces from a compact catalog payload', () => {
		const messages = buildCatalogViewMessages({
			title: 'Workspace snapshot',
			root: 'root',
			nodes: [
				{
					id: 'root',
					type: 'Column',
					children: ['kpis', 'mix', 'gauge'],
				},
				{
					id: 'kpis',
					type: 'Grid',
					props: { columns: 2 },
					children: ['total'],
				},
				{
					id: 'total',
					type: 'StatCard',
					props: { label: 'Total', value: '12', icon: 'layers', color: 'teal', ring: 50 },
				},
				{
					id: 'mix',
					type: 'DonutChart',
					props: {
						chartLabel: '12',
						data: [
							{ name: 'Pending', value: 5, color: 'yellow' },
							{ name: 'Done', value: 7, color: 'green' },
						],
					},
				},
				{
					id: 'gauge',
					type: 'GaugeChart',
					props: { numericValue: 58, label: '58%', color: 'green' },
				},
			],
		})

		const flat = JSON.stringify(messages)
		expect(flat).toContain('Workspace snapshot')
		expect(flat).toContain('StatCard')
		expect(flat).toContain('DonutChart')
		expect(flat).toContain('GaugeChart')
		expect(flat).toContain('"base":{"literalNumber":1}')
		const processor = new A2uiMessageProcessor()
		expect(() => processor.processMessages(messages)).not.toThrow()
	})

	it('strips unknown component types and dangling children', () => {
		const messages = buildCatalogViewMessages({
			root: 'root',
			nodes: [
				{ id: 'root', type: 'Column', children: ['safe', 'evil'] },
				{ id: 'safe', type: 'Text', props: { text: 'Safe title' } },
				{ id: 'evil', type: 'NotAWidget', props: { text: 'pwned' } },
			],
		})
		const flat = JSON.stringify(messages)
		expect(flat).toContain('Safe title')
		expect(flat).not.toContain('NotAWidget')
		expect(flat).not.toContain('pwned')
	})

	it('wires send-prompt and open-task button actions', () => {
		const messages = buildCatalogViewMessages({
			catalog: {
				root: 'root',
				nodes: [
					{ id: 'root', type: 'Column', children: ['ask', 'open'] },
					{
						id: 'ask',
						type: 'Button',
						props: { label: 'Chart again', actionPrompt: 'Chart my tasks' },
					},
					{
						id: 'open',
						type: 'Button',
						props: { label: 'Open report', actionTaskId: 'task-9' },
					},
				],
			},
		})
		const flat = JSON.stringify(messages)
		expect(flat).toContain('send-prompt')
		expect(flat).toContain('Chart my tasks')
		expect(flat).toContain('open-task')
		expect(flat).toContain('task-9')
		expect(
			promptFromA2uiAction({
				actionName: 'send-prompt',
				sourceComponentId: 'ask',
				timestamp: '2026-01-01T00:00:00.000Z',
				context: { prompt: 'Chart my tasks' },
			}),
		).toBe('Chart my tasks')
	})
})
