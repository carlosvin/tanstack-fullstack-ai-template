import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { getSkillPaths, readSkillDirectories } from './validateSkills.mjs'

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export function getPluginPaths(rootDir = defaultRootDir) {
	return {
		rootDir,
		pluginDir: path.join(rootDir, 'plugin'),
		pluginSkillsDir: path.join(rootDir, 'plugin', 'skills'),
		pluginManifestPath: path.join(rootDir, 'plugin', 'plugin.json'),
	}
}

export async function pathExists(targetPath) {
	try {
		await fs.lstat(targetPath)
		return true
	} catch (error) {
		if (error && error.code === 'ENOENT') return false
		throw error
	}
}

async function removeDirectoryContents(dirPath) {
	if (!(await pathExists(dirPath))) {
		await fs.mkdir(dirPath, { recursive: true })
		return
	}
	const entries = await fs.readdir(dirPath, { withFileTypes: true })
	for (const entry of entries) {
		await fs.rm(path.join(dirPath, entry.name), { recursive: true, force: true })
	}
}

async function copyDirectory(sourceDir, destDir) {
	await fs.mkdir(destDir, { recursive: true })
	const entries = await fs.readdir(sourceDir, { withFileTypes: true })
	for (const entry of entries) {
		const from = path.join(sourceDir, entry.name)
		const to = path.join(destDir, entry.name)
		if (entry.isDirectory()) {
			await copyDirectory(from, to)
		} else if (entry.isSymbolicLink()) {
			const target = await fs.readlink(from)
			await fs.symlink(target, to)
		} else {
			await fs.copyFile(from, to)
		}
	}
}

/**
 * Copy `.agents/skills` → `plugin/skills` so the Agent Plugin package is
 * self-contained while `.agents/skills` remains the authoring / CLI source.
 */
export async function syncPluginSkills({ rootDir = defaultRootDir, logger = console } = {}) {
	const { agentSkillsDir } = getSkillPaths(rootDir)
	const { pluginSkillsDir } = getPluginPaths(rootDir)
	const skillIds = await readSkillDirectories(agentSkillsDir)

	await fs.mkdir(path.dirname(pluginSkillsDir), { recursive: true })
	await removeDirectoryContents(pluginSkillsDir)

	for (const skillId of skillIds) {
		await copyDirectory(path.join(agentSkillsDir, skillId), path.join(pluginSkillsDir, skillId))
	}

	logger.log(`Synced ${skillIds.length} skill(s) from .agents/skills → plugin/skills.`)
	return skillIds
}

async function main() {
	await syncPluginSkills()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exit(1)
	})
}
