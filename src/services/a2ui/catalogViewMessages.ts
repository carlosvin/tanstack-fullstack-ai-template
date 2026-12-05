/**
 * Normalizes compact `showCatalogView` payloads into sealed, allowlisted A2UI
 * messages. The AI supplies a flat node list without `{ literalString }` /
 * `{ explicitList }` boilerplate; output still goes through
 * `buildSealedA2uiMessages` so unknown types and dangling refs are dropped.
 */

import type { ServerToClientMessage } from '@a2ui-bridge/core'
import { isAllowedA2uiComponent } from '@/services/a2ui/mantineCatalog'
import {
	buildNoteMessages,
	buildSealedA2uiMessages,
	type ComponentInstance,
	parseJsonObject,
} from '@/services/a2ui/taskViewMessages'
import { type CatalogNode, type CatalogNodeProps, ShowCatalogViewInputSchema } from '@/services/schemas/schemas'

const SERIES_CHARTS = new Set(['barchart', 'linechart', 'areachart', 'radarchart'])
const NUMERIC_VALUE_WIDGETS = new Set([
	'gaugechart',
	'gauge',
	'progress',
	'progressbar',
	'ringprogress',
	'circularprogress',
	'slider',
])
const LIST_CONTAINERS = new Set(['column', 'row', 'list', 'stack', 'group'])

const STRING_PROPS = [
	'text',
	'title',
	'label',
	'message',
	'description',
	'color',
	'variant',
	'size',
	'icon',
	'gap',
	'align',
	'justify',
	'dataKey',
	'orientation',
	'chartLabel',
	'barsLabel',
	'valueLabel',
	'defaultValue',
	'delta',
	'deltaColor',
] as const satisfies ReadonlyArray<keyof CatalogNodeProps>

const NUMBER_PROPS = ['level', 'height', 'thickness', 'ring', 'min', 'max', 'target'] as const satisfies ReadonlyArray<
	keyof CatalogNodeProps
>

const BOOL_PROPS = [
	'grow',
	'withBorder',
	'striped',
	'withLegend',
	'withLabels',
	'multiple',
] as const satisfies ReadonlyArray<keyof CatalogNodeProps>

function canonicalType(rawType: string): string {
	const lower = rawType.toLowerCase()
	if (lower === 'tabs') return 'TabsNav'
	if (lower === 'icon') return 'ThemeIcon'
	if (lower === 'modal' || lower === 'dialog') return 'Paper'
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

function assignLiteralProps(body: Record<string, unknown>, props: CatalogNodeProps) {
	for (const key of STRING_PROPS) {
		const value = props[key]
		if (typeof value === 'string') body[key] = { literalString: value }
	}
	for (const key of NUMBER_PROPS) {
		const value = props[key]
		if (typeof value === 'number') body[key] = { literalNumber: value }
	}
	for (const key of BOOL_PROPS) {
		const value = props[key]
		if (typeof value === 'boolean') body[key] = { literalBool: value }
	}
	if (props.usageHint !== undefined) body.usageHint = props.usageHint
	if (props.chartSize !== undefined) body.size = { literalNumber: props.chartSize }
}

function normalizeNode(node: CatalogNode, allocateId: (preferred: string) => string): ComponentInstance[] {
	const type = canonicalType(node.type)
	if (!isAllowedA2uiComponent(type)) {
		return [{ id: node.id, component: { [node.type]: {} } }]
	}

	const props = node.props ?? {}
	const extra: ComponentInstance[] = []
	const body: Record<string, unknown> = {}
	const kind = type.toLowerCase()
	const isSparkline = kind === 'sparkline'

	assignLiteralProps(body, props)

	const cols = responsiveColumns(props.columns)
	if (cols) body.columns = cols

	if (NUMERIC_VALUE_WIDGETS.has(kind)) {
		const numeric = parseNumericMetric(props.numericValue, props.value)
		if (numeric !== undefined) body.value = { literalNumber: numeric }
		if (props.color !== undefined) body.filledColor = { literalString: props.color }
	} else if (props.value !== undefined) {
		body.value = { literalString: props.value }
	} else if (props.numericValue !== undefined) {
		body.value = { literalString: String(props.numericValue) }
	}

	// StatCard reads `sparkline`; SparklineAdapter reads numeric `data`.
	if (props.sparkline !== undefined) body.sparkline = props.sparkline
	if (isSparkline) {
		const values =
			props.sparkline ??
			props.data
				?.map((point) => point.value)
				.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
		if (values && values.length > 0) body.data = values
	}

	if (props.tabs !== undefined) body.tabs = props.tabs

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
		if (SERIES_CHARTS.has(kind)) {
			const categoryKey = props.dataKey ?? 'name'
			body.data = props.data.map((point) => {
				const row: Record<string, unknown> = {
					[categoryKey]: { literalString: point.name },
				}
				if (categoryKey !== 'name') row.name = { literalString: point.name }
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

	if (kind === 'text') {
		body.text = { literalString: props.text ?? props.label ?? props.title ?? props.value ?? '' }
	}

	if (kind === 'button' || kind === 'btn') {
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
		if (LIST_CONTAINERS.has(kind)) {
			body.children = { explicitList: [node.child] }
		} else {
			body.child = node.child
		}
	} else if (LIST_CONTAINERS.has(kind)) {
		body.children = { explicitList: [] }
	} else if (kind === 'card') {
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

export function buildCatalogViewMessages(payload: unknown): ServerToClientMessage[] {
	const raw = parseJsonObject(payload)
	if (!raw) return buildNoteMessages('This view has no data yet.')
	if ('error' in raw && typeof raw.error === 'string') {
		return buildNoteMessages(raw.error.slice(0, 240))
	}

	const candidate = 'catalog' in raw && typeof raw.catalog === 'object' && raw.catalog !== null ? raw.catalog : raw
	const parsed = ShowCatalogViewInputSchema.safeParse(candidate)
	if (!parsed.success) return buildNoteMessages('This view has no data yet.')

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
		return buildNoteMessages('This view has no data yet.')
	}
	return sealed
}
