import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
	checkCompanionPresence,
	REQUIRED_SKILLS,
} from '../../.agents/skills/tanstack-promptable-fullstack-app-template/scripts/check-companion-presence.mjs'
import {
	extractArchitectureChecklist,
	loadArchitectureChecklist,
} from '../../.agents/skills/tanstack-promptable-fullstack-app-template/scripts/print-architecture-checklist.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

describe('architecture skill scripts', () => {
	it('extracts Architecture Checklist bullets from SKILL.md', async () => {
		const bullets = await loadArchitectureChecklist(
			path.join(rootDir, '.agents/skills/tanstack-promptable-fullstack-app-template/SKILL.md'),
		)
		expect(bullets.length).toBeGreaterThan(5)
		expect(bullets.some((bullet) => /tools-layer schema/i.test(bullet))).toBe(true)
	})

	it('rejects markdown without the checklist heading', () => {
		expect(() => extractArchitectureChecklist('# No checklist\n')).toThrow(/Missing/)
	})

	it('reports all companion skills present under .agents/skills', async () => {
		const result = await checkCompanionPresence(path.join(rootDir, '.agents/skills'))
		expect(result.ok).toBe(true)
		expect(result.missing).toEqual([])
		expect(new Set(result.present)).toEqual(new Set(REQUIRED_SKILLS))
	})
})
