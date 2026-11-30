import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { getPluginPaths } from './syncPluginSkills.mjs'
import { getSkillPaths, readSkillDirectories } from './validateSkills.mjs'

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PLUGIN_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json'
const MCP_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json'
const schemasDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schemas')

let ajvInstance

async function getAjv() {
	if (ajvInstance) return ajvInstance
	const pluginSchema = JSON.parse(await fs.readFile(path.join(schemasDir, 'plugin.schema.json'), 'utf8'))
	const mcpSchema = JSON.parse(await fs.readFile(path.join(schemasDir, 'mcp.schema.json'), 'utf8'))
	ajvInstance = new Ajv2020({ allErrors: true, strict: false })
	ajvInstance.addSchema(pluginSchema)
	ajvInstance.addSchema(mcpSchema)
	return ajvInstance
}

function formatAjvErrors(validate) {
	return (validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`).join('; ')
}

async function pathExists(targetPath) {
	try {
		await fs.lstat(targetPath)
		return true
	} catch (error) {
		if (error && error.code === 'ENOENT') return false
		throw error
	}
}

async function collectRelativeFiles(dirPath, prefix = '') {
	const entries = await fs.readdir(dirPath, { withFileTypes: true })
	const files = []
	for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name
		const absolute = path.join(dirPath, entry.name)
		if (entry.isDirectory()) {
			files.push(...(await collectRelativeFiles(absolute, relative)))
		} else if (entry.isFile()) {
			files.push(relative)
		} else if (entry.isSymbolicLink()) {
			throw new Error(`${absolute}: plugin skill trees must be real files (no symlinks)`)
		}
	}
	return files
}

async function fileDigest(filePath) {
	const bytes = await fs.readFile(filePath)
	return createHash('sha256').update(bytes).digest('hex')
}

export async function assertAgentsSkillsIsRealDirectory(rootDir = defaultRootDir) {
	const { agentSkillsDir } = getSkillPaths(rootDir)
	const stat = await fs.lstat(agentSkillsDir)
	if (stat.isSymbolicLink()) {
		throw new Error(
			'.agents/skills must remain a real directory (not a symlink) so npx skills, raw.githubusercontent.com URLs, and in-repo agents keep working.',
		)
	}
	if (!stat.isDirectory()) {
		throw new Error('.agents/skills must be a directory')
	}
}

export async function validatePluginManifest(rootDir = defaultRootDir) {
	const { pluginManifestPath, pluginDir } = getPluginPaths(rootDir)
	if (!(await pathExists(pluginManifestPath))) {
		throw new Error('Missing plugin/plugin.json')
	}

	const raw = await fs.readFile(pluginManifestPath, 'utf8')
	let manifest
	try {
		manifest = JSON.parse(raw)
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		throw new Error(`plugin/plugin.json is not valid JSON: ${message}`)
	}

	if (manifest.$schema !== PLUGIN_SCHEMA) {
		throw new Error(`plugin/plugin.json $schema must be ${PLUGIN_SCHEMA}`)
	}
	if (manifest.mcpServers !== undefined) {
		throw new Error('plugin/plugin.json must not declare mcpServers (use plugin/mcp.json)')
	}

	const ajv = await getAjv()
	const validate = ajv.getSchema(PLUGIN_SCHEMA)
	if (!validate) {
		throw new Error(`Failed to load vendored schema ${PLUGIN_SCHEMA}`)
	}
	if (!validate(manifest)) {
		throw new Error(`plugin/plugin.json failed Agent Plugins schema: ${formatAjvErrors(validate)}`)
	}

	const mcpPath = path.join(pluginDir, 'mcp.json')
	if (await pathExists(mcpPath)) {
		const mcpRaw = await fs.readFile(mcpPath, 'utf8')
		let mcpConfig
		try {
			mcpConfig = JSON.parse(mcpRaw)
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			throw new Error(`plugin/mcp.json is not valid JSON: ${message}`)
		}
		if (mcpConfig.$schema !== MCP_SCHEMA) {
			throw new Error(`plugin/mcp.json $schema must be ${MCP_SCHEMA}`)
		}
		const validateMcp = ajv.getSchema(MCP_SCHEMA)
		if (!validateMcp) {
			throw new Error(`Failed to load vendored schema ${MCP_SCHEMA}`)
		}
		if (!validateMcp(mcpConfig)) {
			throw new Error(`plugin/mcp.json failed Agent Plugins schema: ${formatAjvErrors(validateMcp)}`)
		}
		const architectureServer = mcpConfig.mcpServers?.['tanstack-architecture']
		const helperCommand = architectureServer?.command
		if (helperCommand === './bin/architecture-helper.mjs') {
			const helperPath = path.join(pluginDir, 'bin', 'architecture-helper.mjs')
			if (!(await pathExists(helperPath))) {
				throw new Error('plugin/mcp.json references ./bin/architecture-helper.mjs but the file is missing')
			}
		}
		if (architectureServer?.cwd !== undefined) {
			throw new Error(
				'plugin/mcp.json tanstack-architecture must omit cwd (Agent Plugins clients default cwd to the plugin root; Cursor expands CURSOR_PLUGIN_ROOT only, not PLUGIN_ROOT)',
			)
		}
	}

	const cursorManifestPath = path.join(pluginDir, '.cursor-plugin', 'plugin.json')
	if (await pathExists(cursorManifestPath)) {
		const cursorManifest = JSON.parse(await fs.readFile(cursorManifestPath, 'utf8'))
		if (cursorManifest.name !== manifest.name) {
			throw new Error('plugin/.cursor-plugin/plugin.json name must match plugin/plugin.json')
		}
		if (cursorManifest.version !== manifest.version) {
			throw new Error(
				`Version drift: plugin/plugin.json=${manifest.version} vs plugin/.cursor-plugin/plugin.json=${cursorManifest.version}`,
			)
		}
	}

	const marketplacePaths = [
		path.join(rootDir, '.cursor-plugin', 'marketplace.json'),
		path.join(rootDir, '.claude-plugin', 'marketplace.json'),
		path.join(rootDir, '.agents', 'plugins', 'marketplace.json'),
		path.join(rootDir, '.github', 'plugin', 'marketplace.json'),
	]
	for (const marketplacePath of marketplacePaths) {
		if (!(await pathExists(marketplacePath))) {
			continue
		}
		const marketplace = JSON.parse(await fs.readFile(marketplacePath, 'utf8'))
		const entry = (marketplace.plugins ?? []).find((plugin) => plugin.name === manifest.name)
		if (!entry) {
			throw new Error(`${path.relative(rootDir, marketplacePath)} must list ${manifest.name}`)
		}
		if (entry.version && entry.version !== manifest.version) {
			throw new Error(
				`Version drift: plugin/plugin.json=${manifest.version} vs ${path.relative(rootDir, marketplacePath)}=${entry.version}`,
			)
		}
	}

	return manifest
}

export async function assertPluginSkillsMirrorAgents({ rootDir = defaultRootDir } = {}) {
	const { agentSkillsDir } = getSkillPaths(rootDir)
	const { pluginSkillsDir } = getPluginPaths(rootDir)

	if (!(await pathExists(pluginSkillsDir))) {
		throw new Error('Missing plugin/skills — run pnpm skills:sync-plugin')
	}

	const agentIds = await readSkillDirectories(agentSkillsDir)
	const pluginIds = await readSkillDirectories(pluginSkillsDir)

	const missingInPlugin = agentIds.filter((id) => !pluginIds.includes(id))
	const extraInPlugin = pluginIds.filter((id) => !agentIds.includes(id))
	if (missingInPlugin.length > 0 || extraInPlugin.length > 0) {
		throw new Error(
			[
				'plugin/skills skill ids drifted from .agents/skills.',
				missingInPlugin.length ? `missing in plugin: ${missingInPlugin.join(', ')}` : null,
				extraInPlugin.length ? `extra in plugin: ${extraInPlugin.join(', ')}` : null,
				'Run: pnpm skills:sync-plugin',
			]
				.filter(Boolean)
				.join('\n'),
		)
	}

	const drift = []
	for (const skillId of agentIds) {
		const agentFiles = await collectRelativeFiles(path.join(agentSkillsDir, skillId))
		const pluginFiles = await collectRelativeFiles(path.join(pluginSkillsDir, skillId))
		const agentSet = new Set(agentFiles)
		const pluginSet = new Set(pluginFiles)

		for (const file of agentFiles) {
			if (!pluginSet.has(file)) {
				drift.push(`${skillId}: missing plugin/skills/${skillId}/${file}`)
				continue
			}
			const agentHash = await fileDigest(path.join(agentSkillsDir, skillId, file))
			const pluginHash = await fileDigest(path.join(pluginSkillsDir, skillId, file))
			if (agentHash !== pluginHash) {
				drift.push(`${skillId}: content drift at ${file}`)
			}
		}
		for (const file of pluginFiles) {
			if (!agentSet.has(file)) {
				drift.push(`${skillId}: extra file in plugin/skills/${skillId}/${file}`)
			}
		}
	}

	if (drift.length > 0) {
		throw new Error(
			`plugin/skills is out of sync with .agents/skills:\n${drift.join('\n')}\nRun: pnpm skills:sync-plugin`,
		)
	}

	return agentIds
}

/**
 * Backward-compat + Agent Plugins packaging checks.
 * Old path `.agents/skills` stays authoritative; plugin/skills must mirror it.
 */
export async function validatePlugin({ rootDir = defaultRootDir, logger = console } = {}) {
	await assertAgentsSkillsIsRealDirectory(rootDir)
	const manifest = await validatePluginManifest(rootDir)
	const skillIds = await assertPluginSkillsMirrorAgents({ rootDir })

	for (const skillId of skillIds) {
		const skillMd = path.join(rootDir, '.agents', 'skills', skillId, 'SKILL.md')
		if (!(await pathExists(skillMd))) {
			throw new Error(`Compatibility break: missing .agents/skills/${skillId}/SKILL.md`)
		}
	}

	logger.log(
		`Validated Agent Plugin "${manifest.name}" v${manifest.version ?? 'unversioned'}: ${skillIds.length} skill(s) mirrored; .agents/skills remains the real source tree.`,
	)
	return { manifest, skillIds }
}

async function main() {
	await validatePlugin()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exit(1)
	})
}
