#!/usr/bin/env node
/**
 * Verify the published companion skill set is present next to this skill tree.
 * Looks for sibling skill directories under the skills parent (`.agents/skills` or `plugin/skills`).
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REQUIRED_SKILLS = [
	'tanstack-promptable-fullstack-app-template',
	'observability-and-env',
	'reference-tech-stack',
	'repository-architecture',
	'promptable-ux',
	'agentic-ux',
]

const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillsRoot = path.resolve(skillDir, '..')

export async function checkCompanionPresence(root = skillsRoot) {
	const missing = []
	const present = []
	for (const id of REQUIRED_SKILLS) {
		const skillMd = path.join(root, id, 'SKILL.md')
		try {
			await fs.access(skillMd)
			present.push(id)
		} catch {
			missing.push(id)
		}
	}
	return { root, present, missing, ok: missing.length === 0 }
}

async function main() {
	const result = await checkCompanionPresence()
	console.log(`Skills root: ${result.root}`)
	console.log(`Present (${result.present.length}): ${result.present.join(', ') || '(none)'}`)
	if (!result.ok) {
		console.error(`Missing (${result.missing.length}): ${result.missing.join(', ')}`)
		process.exit(1)
	}
	console.log('All companion skills present.')
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirectRun) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exit(1)
	})
}
