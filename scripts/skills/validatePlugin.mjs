import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { getPluginPaths, pathExists } from './syncPluginSkills.mjs'
import { getSkillPaths, readSkillDirectories } from './validateSkills.mjs'

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PLUGIN_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json'
const MCP_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json'
const EXPECTED_MARKETPLACE_NAME = 'tanstack-fullstack-marketplace'
const EXPECTED_CLAUDE_MCP_ARG = '${' + 'CLAUDE_PLUGIN_ROOT}/bin/architecture-helper.mjs'
const schemasDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schemas')

let ajvInstance

async function getAjv() {
	if (ajvInstance) return ajvInstance
	const [pluginSchema, mcpSchema] = await Promise.all([
		readJsonFile(path.join(schemasDir, 'plugin.schema.json'), 'schemas/plugin.schema.json'),
		readJsonFile(path.join(schemasDir, 'mcp.schema.json'), 'schemas/mcp.schema.json'),
	])
	ajvInstance = new Ajv2020({ allErrors: true, strict: false })
	ajvInstance.addSchema(pluginSchema)
	ajvInstance.addSchema(mcpSchema)
	return ajvInstance
}

function formatAjvErrors(validate) {
	return (validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`).join('; ')
}

async function readJsonFile(filePath, label) {
	const raw = await fs.readFile(filePath, 'utf8')
	try {
		return JSON.parse(raw)
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		throw new Error(`${label} is not valid JSON: ${message}`)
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

function validateMarketplaceSource(spec, entry, rootDir, pluginDir) {
	const rel = spec.relPath
	const source = entry.source
	let rawPath

	if (typeof source === 'string') {
		rawPath = source
	} else if (
		spec.allowLocalObject &&
		source &&
		typeof source === 'object' &&
		source.source === 'local' &&
		typeof source.path === 'string'
	) {
		rawPath = source.path
	} else {
		const expected = spec.allowLocalObject ? '"./..." or { source: "local", path: "./..." }' : 'a string path'
		throw new Error(`${rel}: plugin entry source must be ${expected}`)
	}

	if (spec.requireDotSlash && !rawPath.startsWith('./')) {
		throw new Error(`${rel}: plugin source path "${rawPath}" must start with "./"`)
	}

	const resolvedSource = path.resolve(rootDir, rawPath)
	if (resolvedSource !== path.resolve(pluginDir)) {
		throw new Error(`${rel}: plugin source "${rawPath}" resolves to ${resolvedSource}, expected ${pluginDir}`)
	}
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

export async function validatePluginManifest(
	rootDir = defaultRootDir,
	{ requireMarketplaces = rootDir === defaultRootDir } = {},
) {
	const { pluginManifestPath, pluginDir } = getPluginPaths(rootDir)
	if (!(await pathExists(pluginManifestPath))) {
		throw new Error('Missing plugin/plugin.json')
	}

	const manifest = await readJsonFile(pluginManifestPath, 'plugin/plugin.json')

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

	let helperExistsPromise
	const hasHelperScript = () => {
		helperExistsPromise ??= pathExists(path.join(pluginDir, 'bin', 'architecture-helper.mjs'))
		return helperExistsPromise
	}

	const mcpPath = path.join(pluginDir, 'mcp.json')
	if (await pathExists(mcpPath)) {
		const mcpConfig = await readJsonFile(mcpPath, 'plugin/mcp.json')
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
		if (architectureServer?.command === './bin/architecture-helper.mjs' && !(await hasHelperScript())) {
			throw new Error('plugin/mcp.json references ./bin/architecture-helper.mjs but the file is missing')
		}
		if (architectureServer?.cwd !== undefined) {
			throw new Error(
				'plugin/mcp.json tanstack-architecture must omit cwd (Agent Plugins clients default cwd to the plugin root; Cursor expands CURSOR_PLUGIN_ROOT only, not PLUGIN_ROOT)',
			)
		}
	}

	const claudeMcpPath = path.join(pluginDir, '.mcp.json')
	if (await pathExists(claudeMcpPath)) {
		const claudeMcp = await readJsonFile(claudeMcpPath, 'plugin/.mcp.json')
		const server = claudeMcp.mcpServers?.['tanstack-architecture']
		if (!server || server.command !== 'node' || !Array.isArray(server.args)) {
			throw new Error('plugin/.mcp.json must define mcpServers.tanstack-architecture with command "node" and args')
		}
		if (server.args[0] !== EXPECTED_CLAUDE_MCP_ARG) {
			throw new Error(`plugin/.mcp.json tanstack-architecture args[0] must be ${EXPECTED_CLAUDE_MCP_ARG}`)
		}
		if (!(await hasHelperScript())) {
			throw new Error('plugin/.mcp.json references bin/architecture-helper.mjs but the file is missing')
		}
	}

	const cursorManifestPath = path.join(pluginDir, '.cursor-plugin', 'plugin.json')
	if (await pathExists(cursorManifestPath)) {
		const cursorManifest = await readJsonFile(cursorManifestPath, 'plugin/.cursor-plugin/plugin.json')
		if (cursorManifest.name !== manifest.name) {
			throw new Error('plugin/.cursor-plugin/plugin.json name must match plugin/plugin.json')
		}
		if (cursorManifest.version !== manifest.version) {
			throw new Error(
				`Version drift: plugin/plugin.json=${manifest.version} vs plugin/.cursor-plugin/plugin.json=${cursorManifest.version}`,
			)
		}
	}

	const marketplaceSpecs = [
		{ relPath: '.cursor-plugin/marketplace.json', requireDotSlash: false },
		{ relPath: '.claude-plugin/marketplace.json', requireDotSlash: true },
		{ relPath: '.agents/plugins/marketplace.json', allowLocalObject: true, requireDotSlash: true },
		{ relPath: '.github/plugin/marketplace.json', requireDotSlash: true },
	]
	await Promise.all(
		marketplaceSpecs.map(async (spec) => {
			const marketplacePath = path.join(rootDir, spec.relPath)
			if (!(await pathExists(marketplacePath))) {
				if (requireMarketplaces) {
					throw new Error(`Missing marketplace manifest: ${spec.relPath}`)
				}
				return
			}
			const marketplace = await readJsonFile(marketplacePath, spec.relPath)
			if (marketplace.name !== EXPECTED_MARKETPLACE_NAME) {
				throw new Error(
					`${spec.relPath}: marketplace name must be "${EXPECTED_MARKETPLACE_NAME}" (got "${marketplace.name ?? ''}")`,
				)
			}
			if (marketplace.metadata?.version !== undefined && marketplace.metadata.version !== manifest.version) {
				throw new Error(
					`Version drift: plugin/plugin.json=${manifest.version} vs ${spec.relPath} metadata.version=${marketplace.metadata.version}`,
				)
			}
			const entry = (marketplace.plugins ?? []).find((plugin) => plugin.name === manifest.name)
			if (!entry) {
				throw new Error(`${spec.relPath} must list ${manifest.name}`)
			}
			if (!entry.version) {
				throw new Error(`${spec.relPath}: entry for ${manifest.name} must specify version=${manifest.version}`)
			}
			if (entry.version !== manifest.version) {
				throw new Error(`Version drift: plugin/plugin.json=${manifest.version} vs ${spec.relPath}=${entry.version}`)
			}
			validateMarketplaceSource(spec, entry, rootDir, pluginDir)
		}),
	)

	return manifest
}

export async function assertPluginSkillsMirrorAgents({ rootDir = defaultRootDir } = {}) {
	const { agentSkillsDir } = getSkillPaths(rootDir)
	const { pluginSkillsDir } = getPluginPaths(rootDir)

	if (!(await pathExists(pluginSkillsDir))) {
		throw new Error('Missing plugin/skills — run pnpm skills:sync-plugin')
	}

	const [agentIds, pluginIds] = await Promise.all([
		readSkillDirectories(agentSkillsDir),
		readSkillDirectories(pluginSkillsDir),
	])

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

	const perSkillDrift = await Promise.all(
		agentIds.map(async (skillId) => {
			const [agentFiles, pluginFiles] = await Promise.all([
				collectRelativeFiles(path.join(agentSkillsDir, skillId)),
				collectRelativeFiles(path.join(pluginSkillsDir, skillId)),
			])
			const agentSet = new Set(agentFiles)
			const pluginSet = new Set(pluginFiles)
			if (!agentSet.has('SKILL.md')) {
				throw new Error(`Compatibility break: missing .agents/skills/${skillId}/SKILL.md`)
			}

			const messages = []
			await Promise.all(
				agentFiles.map(async (file) => {
					if (!pluginSet.has(file)) {
						messages.push(`${skillId}: missing plugin/skills/${skillId}/${file}`)
						return
					}
					const [agentHash, pluginHash] = await Promise.all([
						fileDigest(path.join(agentSkillsDir, skillId, file)),
						fileDigest(path.join(pluginSkillsDir, skillId, file)),
					])
					if (agentHash !== pluginHash) {
						messages.push(`${skillId}: content drift at ${file}`)
					}
				}),
			)
			for (const file of pluginFiles) {
				if (!agentSet.has(file)) {
					messages.push(`${skillId}: extra file in plugin/skills/${skillId}/${file}`)
				}
			}
			return messages
		}),
	)

	const drift = perSkillDrift.flat()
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
export async function validatePlugin({
	rootDir = defaultRootDir,
	logger = console,
	requireMarketplaces = rootDir === defaultRootDir,
} = {}) {
	await assertAgentsSkillsIsRealDirectory(rootDir)
	const manifest = await validatePluginManifest(rootDir, { requireMarketplaces })
	const skillIds = await assertPluginSkillsMirrorAgents({ rootDir })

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
