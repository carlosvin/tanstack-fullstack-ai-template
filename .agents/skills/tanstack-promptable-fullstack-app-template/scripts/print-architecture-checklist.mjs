#!/usr/bin/env node
/**
 * Print the Architecture Checklist from this skill's SKILL.md.
 * Usage: node scripts/print-architecture-checklist.mjs
 * From plugin root: node skills/tanstack-promptable-fullstack-app-template/scripts/print-architecture-checklist.mjs
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillMdPath = path.join(skillDir, 'SKILL.md')
const HEADING = '## Architecture Checklist'

export function extractArchitectureChecklist(skillMarkdown) {
	const start = skillMarkdown.indexOf(HEADING)
	if (start < 0) {
		throw new Error(`Missing "${HEADING}" in ${skillMdPath}`)
	}
	const after = skillMarkdown.slice(start + HEADING.length)
	const nextHeading = after.search(/\n##\s+/)
	const section = (nextHeading < 0 ? after : after.slice(0, nextHeading)).trim()
	const bullets = section
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.startsWith('- '))
		.map((line) => line.slice(2).trim())
	if (bullets.length === 0) {
		throw new Error(`No checklist bullets under "${HEADING}"`)
	}
	return bullets
}

export async function loadArchitectureChecklist(skillPath = skillMdPath) {
	const raw = await fs.readFile(skillPath, 'utf8')
	return extractArchitectureChecklist(raw)
}

async function main() {
	const bullets = await loadArchitectureChecklist()
	console.log('Architecture Checklist\n')
	for (const [index, bullet] of bullets.entries()) {
		console.log(`${index + 1}. ${bullet}`)
	}
	console.log(`\n(${bullets.length} items — from ${path.relative(process.cwd(), skillMdPath) || skillMdPath})`)
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirectRun) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exit(1)
	})
}
