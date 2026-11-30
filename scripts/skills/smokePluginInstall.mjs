#!/usr/bin/env node
/**
 * Phase C install smoke: simulate a Cursor local plugin load path and exercise
 * the optional MCP helper the way a conformant Agent Plugins client would
 * (cwd = plugin root; relative ./bin command).
 *
 * Does not require a running Cursor UI. Optional: when ~/.cursor/plugins/local
 * exists and is writable, also stage a copy there for manual Customize checks.
 */
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { getPluginPaths } from './syncPluginSkills.mjs'
import { validatePlugin } from './validatePlugin.mjs'

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const EXPECTED_SKILLS = [
	'agentic-ux',
	'observability-and-env',
	'promptable-ux',
	'reference-tech-stack',
	'repository-architecture',
	'tanstack-promptable-fullstack-app-template',
]

async function pathExists(targetPath) {
	try {
		await fs.access(targetPath)
		return true
	} catch {
		return false
	}
}

async function copyPluginTree(srcDir, destDir) {
	await fs.cp(srcDir, destDir, {
		recursive: true,
		filter: (source) => {
			const base = path.basename(source)
			return base !== 'node_modules' && base !== '.DS_Store'
		},
	})
}

function encodeMcpMessage(message) {
	const body = Buffer.from(JSON.stringify(message), 'utf8')
	return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'utf8'), body])
}

async function mcpRoundTrip(pluginRoot, { timeoutMs = 8000 } = {}) {
	const helperPath = path.join(pluginRoot, 'bin', 'architecture-helper.mjs')
	const child = spawn(process.execPath, [helperPath], {
		cwd: pluginRoot,
		stdio: ['pipe', 'pipe', 'pipe'],
		env: {
			...process.env,
			PLUGIN_ROOT: pluginRoot,
			PLUGIN_DATA: path.join(pluginRoot, '.plugin-data'),
		},
	})

	let stdout = Buffer.alloc(0)
	let stderr = ''
	child.stdout.on('data', (chunk) => {
		stdout = Buffer.concat([stdout, chunk])
	})
	child.stderr.on('data', (chunk) => {
		stderr += chunk.toString('utf8')
	})

	const readResponse = () =>
		new Promise((resolve, reject) => {
			const started = Date.now()
			const tick = () => {
				const headerEnd = stdout.indexOf('\r\n\r\n')
				if (headerEnd >= 0) {
					const header = stdout.slice(0, headerEnd).toString('utf8')
					const match = /Content-Length:\s*(\d+)/i.exec(header)
					if (match) {
						const length = Number(match[1])
						const bodyStart = headerEnd + 4
						if (stdout.length >= bodyStart + length) {
							const body = stdout.slice(bodyStart, bodyStart + length).toString('utf8')
							stdout = stdout.slice(bodyStart + length)
							try {
								resolve(JSON.parse(body))
								return
							} catch (error) {
								reject(error)
								return
							}
						}
					}
				}
				if (Date.now() - started > timeoutMs) {
					reject(new Error(`MCP response timeout. stderr=${stderr || '(empty)'}`))
					return
				}
				setTimeout(tick, 25)
			}
			tick()
		})

	try {
		child.stdin.write(
			encodeMcpMessage({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: {
					protocolVersion: '2024-11-05',
					capabilities: {},
					clientInfo: { name: 'plugin-smoke', version: '0.0.0' },
				},
			}),
		)
		const init = await readResponse()
		if (init.error) throw new Error(`initialize failed: ${JSON.stringify(init.error)}`)

		child.stdin.write(encodeMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }))
		child.stdin.write(encodeMcpMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))
		const tools = await readResponse()
		const toolNames = (tools.result?.tools ?? []).map((tool) => tool.name).sort()

		child.stdin.write(
			encodeMcpMessage({
				jsonrpc: '2.0',
				id: 3,
				method: 'tools/call',
				params: { name: 'companion_presence', arguments: {} },
			}),
		)
		const presence = await readResponse()
		const presencePayload =
			presence.result?.structuredContent ?? JSON.parse(presence.result?.content?.[0]?.text ?? '{}')

		child.stdin.write(
			encodeMcpMessage({
				jsonrpc: '2.0',
				id: 4,
				method: 'tools/call',
				params: { name: 'list_published_skills', arguments: {} },
			}),
		)
		const listed = await readResponse()
		const listedPayload = listed.result?.structuredContent ?? JSON.parse(listed.result?.content?.[0]?.text ?? '{}')

		return {
			toolNames,
			presence: presencePayload,
			skills: listedPayload.skills ?? [],
			serverInfo: init.result?.serverInfo,
		}
	} finally {
		child.stdin.end()
		child.kill('SIGTERM')
	}
}

export async function smokePluginInstall({ rootDir = defaultRootDir, logger = console, stageLocal = true } = {}) {
	const { pluginDir } = getPluginPaths(rootDir)
	const manifest = await validatePlugin({ rootDir, logger: { log() {} } })

	const mcpPath = path.join(pluginDir, 'mcp.json')
	const mcp = JSON.parse(await fs.readFile(mcpPath, 'utf8'))
	const server = mcp.mcpServers?.['tanstack-architecture']
	if (!server || server.command !== './bin/architecture-helper.mjs') {
		throw new Error(
			'Expected tanstack-architecture MCP command ./bin/architecture-helper.mjs (plugin-relative; no cwd required)',
		)
	}
	if (server.cwd !== undefined) {
		throw new Error(
			'mcp.json must omit cwd so Agent Plugins clients default cwd to the plugin root (Cursor-friendly relative command)',
		)
	}

	const cursorManifestPath = path.join(pluginDir, '.cursor-plugin', 'plugin.json')
	if (!(await pathExists(cursorManifestPath))) {
		throw new Error('Missing plugin/.cursor-plugin/plugin.json (Cursor marketplace dual manifest)')
	}
	const cursorManifest = JSON.parse(await fs.readFile(cursorManifestPath, 'utf8'))
	if (cursorManifest.name !== manifest.manifest.name) {
		throw new Error('Cursor plugin.json name must match Agent Plugins plugin.json name')
	}
	if (cursorManifest.version !== manifest.manifest.version) {
		throw new Error(
			`Version drift: plugin/plugin.json is ${manifest.manifest.version}, plugin/.cursor-plugin/plugin.json is ${cursorManifest.version}`,
		)
	}

	const marketplacePath = path.join(rootDir, '.cursor-plugin', 'marketplace.json')
	const marketplace = JSON.parse(await fs.readFile(marketplacePath, 'utf8'))
	const entry = marketplace.plugins?.find((plugin) => plugin.name === manifest.manifest.name)
	if (!entry || entry.source !== 'plugin') {
		throw new Error('marketplace.json must list tanstack-promptable-fullstack with source "plugin"')
	}
	if (entry.version !== manifest.manifest.version) {
		throw new Error(
			`Version drift: plugin/plugin.json is ${manifest.manifest.version}, marketplace entry is ${entry.version}`,
		)
	}

	const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cursor-plugin-local-'))
	const stagedPlugin = path.join(stagingRoot, 'tanstack-promptable-fullstack')
	await copyPluginTree(pluginDir, stagedPlugin)

	const skillIds = []
	for (const skillId of EXPECTED_SKILLS) {
		const skillMd = path.join(stagedPlugin, 'skills', skillId, 'SKILL.md')
		if (!(await pathExists(skillMd))) {
			throw new Error(`Staged local install missing skills/${skillId}/SKILL.md`)
		}
		skillIds.push(skillId)
	}

	const logoPath = path.join(stagedPlugin, 'assets', 'logo.svg')
	if (!(await pathExists(logoPath))) {
		throw new Error('Staged plugin missing assets/logo.svg')
	}

	const mcpSmoke = await mcpRoundTrip(stagedPlugin)
	const missingTools = ['architecture_checklist', 'companion_presence', 'list_published_skills'].filter(
		(name) => !mcpSmoke.toolNames.includes(name),
	)
	if (missingTools.length > 0) {
		throw new Error(`MCP tools/list missing: ${missingTools.join(', ')}`)
	}
	if (JSON.stringify(mcpSmoke.skills) !== JSON.stringify(EXPECTED_SKILLS)) {
		throw new Error(`list_published_skills mismatch: ${JSON.stringify(mcpSmoke.skills)}`)
	}
	if (mcpSmoke.presence?.ok !== true) {
		throw new Error(`companion_presence failed: ${JSON.stringify(mcpSmoke.presence)}`)
	}

	let localStagePath = null
	const cursorLocalRoot = path.join(os.homedir(), '.cursor', 'plugins', 'local')
	if (stageLocal && (await pathExists(path.dirname(cursorLocalRoot)))) {
		await fs.mkdir(cursorLocalRoot, { recursive: true })
		localStagePath = path.join(cursorLocalRoot, 'tanstack-promptable-fullstack')
		await fs.rm(localStagePath, { recursive: true, force: true })
		await copyPluginTree(pluginDir, localStagePath)
		logger.log(`Staged Cursor local plugin at ${localStagePath} (Reload Window / Customize to verify UI).`)
	}

	const report = {
		ok: true,
		pluginName: manifest.manifest.name,
		version: manifest.manifest.version,
		skillIds,
		mcpTools: mcpSmoke.toolNames,
		stagedPlugin,
		localStagePath,
		installPaths: {
			marketplaceImport: 'https://github.com/carlosvin/tanstack-fullstack-ai-template',
			localFolder: '~/.cursor/plugins/local/tanstack-promptable-fullstack',
			agentPluginsRoot: 'plugin/',
			publicSubmit: 'https://cursor.com/marketplace/publish',
		},
	}

	logger.log(
		`Plugin install smoke OK: ${report.pluginName}@${report.version}; ${skillIds.length} skills; MCP tools [${mcpSmoke.toolNames.join(', ')}]`,
	)
	return report
}

async function main() {
	const report = await smokePluginInstall()
	const artifactsDir = process.env.CURSOR_SMOKE_ARTIFACT_DIR
	if (artifactsDir) {
		await fs.mkdir(artifactsDir, { recursive: true })
		await fs.writeFile(path.join(artifactsDir, 'plugin-install-smoke.json'), `${JSON.stringify(report, null, 2)}\n`)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exit(1)
	})
}
