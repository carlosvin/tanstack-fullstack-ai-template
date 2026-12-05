import { toolDefinition } from '@tanstack/ai'
import { createSafeServerTool } from '@/services/ai/serverTool'
import { ShowCatalogViewInputSchema } from '@/services/schemas/schemas'

export const showCatalogViewTool = createSafeServerTool(
	toolDefinition({
		name: 'showCatalogView',
		description:
			'Render a custom interactive Mantine + @mantine/charts A2UI view inline in the conversation. Use this whenever the user asks for custom charts (BarChart, BarsList, DonutChart, PieChart, LineChart, AreaChart, GaugeChart, RadarChart, RadialBarChart, FunnelChart, Sparkline), KPI StatCard grids, DistributionBar, tabbed or accordion breakdowns, callout Alerts, comparison Tables, or interactive follow-up Buttons that go beyond the standard showTasksView presets. Fetch real numbers with data tools first when needed, then pass a flat nodes list starting from root.',
		inputSchema: ShowCatalogViewInputSchema,
	}),
	async (args) => ({ catalog: args }),
)
