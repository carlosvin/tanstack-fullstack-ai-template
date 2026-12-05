/**
 * Normalizes compact `showCatalogView` payloads into sealed, allowlisted A2UI
 * messages rendered by `AgenticA2uiSurface` and `mantineTaskCatalog`.
 *
 * The AI supplies a flat node list (`{ id, type, props, child, children }`)
 * without `{ literalString }` or `{ explicitList }` boilerplate. Every output
 * message still passes through `buildSealedA2uiMessages` (`sealComponentIds`
 * + `acceptA2uiMessages`), so unknown types and dangling references are dropped.
 */

import type { ServerToClientMessage } from '@a2ui-bridge/core'
import { isAllowedA2uiComponent } from '@/services/a2ui/mantineCatalog'
import { buildSealedA2uiMessages, type ComponentInstance } from '@/services/a2ui/taskViewMessages'
import { type CatalogNode, ShowCatalogViewInputSchema } from '@/services/schemas/schemas'

const SERIES_CHARTS = new Set([
	'BarChart',
	'barChart',
	'barchart',
	'LineChart',
	'lineChart',
	'linechart',
	'AreaChart',
	'areaChart',
	'areachart',
	'RadarChart',
	'radarChart',
	'radarchart',
])

const NUMERIC_VALUE_WIDGETS = new Set([
	'GaugeChart',
	'gaugeChart',
	'gaugechart',
	'Gauge',
	'gauge',
	'Progress',
	'progress',
	'ProgressBar',
	'progressBar',
	'RingProgress',
	'ringProgress',
	'CircularProgress',
	'circularProgress',
	'Slider',
	'slider',
])

const LIST_CONTAINERS = new Set(['Column', 'column', 'Row', 'row', 'List', 'list', 'Stack', 'stack', 'Group', 'group'])

function fallbackMessages(text: string): ServerToClientMessage[] {
	return buildSealedA2uiMessages([
		{ id: 'root', component: { Column: { children: { explicitList: ['fallback-note'] } } } },
		{
			id: 'fallback-note',
			component: { Text: { text: { literalString: text.slice(0, 240) }, usageHint: 'body' } },
		},
	])
}

function canonicalType(rawType: string): string {
	if (rawType === 'Tabs' || rawType === 'tabs') return 'TabsNav'
	if (rawType === 'Icon' || rawType === 'icon') return 'ThemeIcon'
	if (rawType === 'Modal' || rawType === 'modal' || rawType === 'Dialog' || rawType === 'dialog') return 'Paper'
	return rawType
}

function parseNumericMetric(numericValue: number | undefined, stringValue: string | undefined): number | undefined {
	if (typeof numericValue === 'number' && Number.isFinite(numericValue)) return numericValue
	if (typeof stringValue === 'string' && stringValue.trim().length > 0) {
		const parsed = Number.parseFloat(stringValue)
		if (Number.isFinite(parsed)) return parsed
	}
	return undefined
}

function responsiveColumns(columns: number | undefined): Record<string, unknown> | undefined {
	if (columns === undefined) return undefined
	if (columns <= 1) return { base: { literalNumber: 1 } }
	return {
		base: { literalNumber: 1 },
		sm: { literalNumber: Math.min(columns, 2) },
		...(columns > 2 ? { md: { literalNumber: columns } } : {}),
	}
}

function createIdAllocator(reserved: Set<string>): (preferred: string) => string {
	return (preferred: string) => {
		if (!reserved.has(preferred)) {
			reserved.add(preferred)
			return preferred
		}
		let suffix = 2
		while (reserved.has(`${preferred}_${suffix}`)) {
			suffix += 1
		}
		const next = `${preferred}_${suffix}`
		reserved.add(next)
		return next
	}
}

function sparklineNumericValues(props: NonNullable<CatalogNode['props']>): number[] | undefined {
	if (props.sparkline !== undefined) return props.sparkline
	if (props.data === undefined) return undefined
	const values = props.data
		.map((point) => point.value)
		.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
	return values.length > 0 ? values : undefined
}

function normalizeNode(node: CatalogNode, allocateId: (preferred: string) => string): ComponentInstance[] {
	const type = canonicalType(node.type)
	if (!isAllowedA2uiComponent(type)) {
		return [{ id: node.id, component: { [node.type]: {} } }]
	}

	const props = node.props ?? {}
	const extra: ComponentInstance[] = []
	const body: Record<string, unknown> = {}
	const isSparkline = type === 'Sparkline' || type === 'sparkline'

	if (props.text !== undefined) body.text = { literalString: props.text }
	if (props.title !== undefined) body.title = { literalString: props.title }
	if (props.label !== undefined) body.label = { literalString: props.label }
	if (props.message !== undefined) body.message = { literalString: props.message }
	if (props.description !== undefined) body.description = { literalString: props.description }
	if (props.color !== undefined) body.color = { literalString: props.color }
	if (props.variant !== undefined) body.variant = { literalString: props.variant }
	if (props.usageHint !== undefined) body.usageHint = props.usageHint
	if (props.level !== undefined) body.level = { literalNumber: props.level }
	if (props.size !== undefined) body.size = { literalString: props.size }
	if (props.icon !== undefined) body.icon = { literalString: props.icon }
	if (props.gap !== undefined) body.gap = { literalString: props.gap }
	if (props.align !== undefined) body.align = { literalString: props.align }
	if (props.justify !== undefined) body.justify = { literalString: props.justify }
	if (props.grow !== undefined) body.grow = { literalBool: props.grow }
	if (props.withBorder !== undefined) body.withBorder = { literalBool: props.withBorder }
	if (props.striped !== undefined) body.striped = { literalBool: props.striped }
	if (props.dataKey !== undefined) body.dataKey = { literalString: props.dataKey }
	if (props.orientation !== undefined) body.orientation = { literalString: props.orientation }
	if (props.chartLabel !== undefined) body.chartLabel = { literalString: props.chartLabel }
	if (props.barsLabel !== undefined) body.barsLabel = { literalString: props.barsLabel }
	if (props.valueLabel !== undefined) body.valueLabel = { literalString: props.valueLabel }
	if (props.withLegend !== undefined) body.withLegend = { literalBool: props.withLegend }
	if (props.withLabels !== undefined) body.withLabels = { literalBool: props.withLabels }
	if (props.height !== undefined) body.height = { literalNumber: props.height }
	if (props.chartSize !== undefined) body.size = { literalNumber: props.chartSize }
	if (props.thickness !== undefined) body.thickness = { literalNumber: props.thickness }
	if (props.defaultValue !== undefined) body.defaultValue = { literalString: props.defaultValue }
	if (props.multiple !== undefined) body.multiple = { literalBool: props.multiple }
	if (props.delta !== undefined) body.delta = { literalString: props.delta }
	if (props.deltaColor !== undefined) body.deltaColor = { literalString: props.deltaColor }
	if (props.ring !== undefined) body.ring = { literalNumber: props.ring }
	if (props.min !== undefined) body.min = { literalNumber: props.min }
	if (props.max !== undefined) body.max = { literalNumber: props.max }
	if (props.target !== undefined) body.target = { literalNumber: props.target }

	const cols = responsiveColumns(props.columns)
	if (cols) body.columns = cols

	if (NUMERIC_VALUE_WIDGETS.has(type)) {
		const numeric = parseNumericMetric(props.numericValue, props.value)
		if (numeric !== undefined) body.value = { literalNumber: numeric }
		if (props.color !== undefined) body.filledColor = { literalString: props.color }
	} else if (props.value !== undefined) {
		body.value = { literalString: props.value }
	} else if (props.numericValue !== undefined) {
		body.value = { literalString: String(props.numericValue) }
	}

	// StatCard reads `sparkline`; SparklineAdapter reads numeric `data`.
	if (props.sparkline !== undefined) {
		body.sparkline = props.sparkline
	}
	if (isSparkline) {
		const values = sparklineNumericValues(props)
		if (values !== undefined) body.data = values
	}

	if (props.tabs !== undefined) {
		body.tabs = props.tabs
	}

	if (props.segments !== undefined) {
		const mappedSegments = props.segments.map((seg) => ({
			...(seg.label ? { label: { literalString: seg.label }, name: { literalString: seg.label } } : {}),
			value: { literalNumber: seg.value },
			...(seg.color ? { color: { literalString: seg.color } } : {}),
		}))
		body.segments = mappedSegments
		body.sections = mappedSegments
	}

	if (props.data !== undefined && !isSparkline) {
		if (SERIES_CHARTS.has(type)) {
			const categoryKey = props.dataKey ?? 'name'
			body.data = props.data.map((point) => {
				const row: Record<string, unknown> = {
					[categoryKey]: { literalString: point.name },
				}
				if (categoryKey !== 'name') {
					row.name = { literalString: point.name }
				}
				if (point.value !== undefined) row.value = { literalNumber: point.value }
				if (point.color !== undefined) row.color = { literalString: point.color }
				for (const entry of point.values ?? []) {
					row[entry.series] = { literalNumber: entry.value }
				}
				return row
			})
			if (props.series && props.series.length > 0) {
				body.series = props.series.map((entry) => ({
					name: { literalString: entry.name },
					color: { literalString: entry.color ?? props.color ?? 'teal' },
					...(entry.label ? { label: { literalString: entry.label } } : {}),
				}))
			} else if (props.data.some((point) => point.value !== undefined)) {
				body.series = [
					{
						name: { literalString: 'value' },
						color: { literalString: props.color ?? 'teal' },
						label: { literalString: props.valueLabel ?? props.label ?? 'Value' },
					},
				]
			}
			if (
				props.variant === 'stacked' ||
				props.variant === 'percent' ||
				props.variant === 'waterfall' ||
				props.variant === 'split' ||
				props.variant === 'stream'
			) {
				body.type = { literalString: props.variant }
			}
		} else {
			const mapped = props.data.map((point) => ({
				name: { literalString: point.name },
				label: { literalString: point.name },
				value: { literalNumber: point.value ?? 0 },
				color: { literalString: point.color ?? props.color ?? 'teal' },
			}))
			body.data = mapped
			if (body.segments === undefined) body.segments = mapped
		}
	}

	if (type === 'Text' || type === 'text') {
		const fallbackText = props.text ?? props.label ?? props.title ?? props.value ?? ''
		body.text = { literalString: fallbackText }
	}

	if (type === 'Button' || type === 'button' || type === 'Btn' || type === 'btn') {
		const labelText = props.label ?? props.text ?? props.title ?? 'Action'
		const childId = node.child ?? allocateId(`${node.id}__label`)
		if (!node.child) {
			extra.push({
				id: childId,
				component: {
					Text: { text: { literalString: labelText }, usageHint: 'body' },
				},
			})
		}
		body.child = childId
		if (props.actionTaskId) {
			body.action = {
				name: 'open-task',
				context: [
					{ key: 'taskId', value: { literalString: props.actionTaskId } },
					{ key: 'title', value: { literalString: labelText } },
				],
			}
		} else if (props.actionPrompt) {
			body.action = {
				name: 'send-prompt',
				context: [{ key: 'prompt', value: { literalString: props.actionPrompt } }],
			}
		} else {
			body.action = { name: 'noop' }
		}
		return [{ id: node.id, component: { [type]: body } }, ...extra]
	}

	if (node.children && node.children.length > 0) {
		body.children = { explicitList: node.children }
	} else if (node.child) {
		if (LIST_CONTAINERS.has(type)) {
			body.children = { explicitList: [node.child] }
		} else {
			body.child = node.child
		}
	} else if (LIST_CONTAINERS.has(type)) {
		body.children = { explicitList: [] }
	} else if (type === 'Card' || type === 'card') {
		const syntheticId = allocateId(`${node.id}__body`)
		const cardText = props.text ?? props.description ?? props.message ?? props.title ?? props.label ?? ''
		extra.push({
			id: syntheticId,
			component: { Text: { text: { literalString: cardText }, usageHint: 'body' } },
		})
		body.child = syntheticId
	}

	return [{ id: node.id, component: { [type]: body } }, ...extra]
}

function unpackPayload(payload: unknown): unknown {
	if (typeof payload !== 'string') return payload
	try {
		return JSON.parse(payload)
	} catch {
		return null
	}
}

export function buildCatalogViewMessages(payload: unknown): ServerToClientMessage[] {
	const raw = unpackPayload(payload)
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return fallbackMessages('This view has no data yet.')
	}
	if ('error' in raw && typeof raw.error === 'string') {
		return fallbackMessages(raw.error)
	}

	const candidate = 'catalog' in raw && typeof raw.catalog === 'object' && raw.catalog !== null ? raw.catalog : raw
	const parsed = ShowCatalogViewInputSchema.safeParse(candidate)
	if (!parsed.success) {
		return fallbackMessages('This view has no data yet.')
	}

	const { title, root, nodes } = parsed.data
	const allocateId = createIdAllocator(new Set(nodes.map((node) => node.id)))
	const components: ComponentInstance[] = []
	for (const node of nodes) {
		components.push(...normalizeNode(node, allocateId))
	}

	let effectiveRoot = root
	if (title) {
		const wrapperId = allocateId('__catalog_wrapper__')
		const headingId = allocateId('__catalog_heading__')
		effectiveRoot = wrapperId
		components.unshift(
			{
				id: wrapperId,
				component: {
					Column: {
						gap: { literalString: 'md' },
						children: { explicitList: [headingId, root] },
					},
				},
			},
			{
				id: headingId,
				component: { Title: { text: { literalString: title }, level: { literalNumber: 4 } } },
			},
		)
	}

	const sealed = buildSealedA2uiMessages(components, effectiveRoot)
	const begin = sealed.find((msg) => msg.beginRendering)?.beginRendering
	const surface = sealed.find((msg) => msg.surfaceUpdate)?.surfaceUpdate
	if (!begin || !surface?.components.some((item) => item.id === begin.root)) {
		return fallbackMessages('This view has no data yet.')
	}
	return sealed
}
