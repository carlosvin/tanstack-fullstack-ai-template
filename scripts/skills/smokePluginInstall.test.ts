import { describe, expect, it } from 'vitest'
import { smokePluginInstall } from './smokePluginInstall.mjs'

describe('smokePluginInstall', () => {
	it('stages a local Cursor plugin tree and exercises MCP tools', async () => {
		const report = await smokePluginInstall({
			stageLocal: false,
			logger: { log() {} },
		})
		expect(report.ok).toBe(true)
		expect(report.pluginName).toBe('tanstack-promptable-fullstack')
		expect(report.skillIds).toHaveLength(6)
		expect(report.mcpTools).toEqual(['architecture_checklist', 'companion_presence', 'list_published_skills'])
		expect(report.installPaths.localFolder).toContain('.cursor/plugins/local')
	})
})
