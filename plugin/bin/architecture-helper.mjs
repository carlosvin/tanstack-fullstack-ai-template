#!/usr/bin/env node
/**
 * Minimal MCP stdio server for the tanstack-promptable-fullstack plugin.
 * Tools: list_published_skills, architecture_checklist, companion_presence.
 * No secrets. Uses only Node builtins + the skill scripts shipped in this plugin.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillsRoot = path.join(pluginRoot, 'skills')
const architectureSkillDir = path.join(skillsRoot, 'tanstack-promptable-fullstack-app-template')

async function importSkillScript(relativeFromArchitectureSkill) {
	const absolute = path.join(architectureSkillDir, relativeFromArchitectureSkill)
	return import(pathToFileURL(absolute).href)
}

const TOOLS = [
	{
		name: 'list_published_skills',
		description: 'List the six Agent Skills shipped in this plugin (ids only).',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	},
	{
		name: 'architecture_checklist',
		description: 'Return the Architecture Checklist bullets from the tanstack-promptable-fullstack-app-template skill.',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	},
	{
		name: 'companion_presence',
		description: 'Verify all companion skill directories are present under plugin/skills.',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	},
]

async function callTool(name) {
	if (name === 'list_published_skills') {
		const entries = await fs.readdir(skillsRoot, { withFileTypes: true })
		const ids = entries
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.sort()
		return { skills: ids }
	}
	if (name === 'architecture_checklist') {
		const { loadArchitectureChecklist } = await importSkillScript('scripts/print-architecture-checklist.mjs')
		const bullets = await loadArchitectureChecklist(path.join(architectureSkillDir, 'SKILL.md'))
		return { checklist: bullets }
	}
	if (name === 'companion_presence') {
		const { checkCompanionPresence } = await importSkillScript('scripts/check-companion-presence.mjs')
		return checkCompanionPresence(skillsRoot)
	}
	throw new Error(`Unknown tool: ${name}`)
}

function writeMessage(message) {
	const body = Buffer.from(JSON.stringify(message), 'utf8')
	process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`)
	process.stdout.write(body)
}

function okResult(id, structured) {
	return {
		jsonrpc: '2.0',
		id,
		result: {
			content: [{ type: 'text', text: JSON.stringify(structured, null, 2) }],
			structuredContent: structured,
		},
	}
}

function errorResult(id, code, message) {
	return { jsonrpc: '2.0', id, error: { code, message } }
}

async function handleRequest(message) {
	const { id, method, params } = message
	if (method === 'initialize') {
		return {
			jsonrpc: '2.0',
			id,
			result: {
				protocolVersion: params?.protocolVersion ?? '2024-11-05',
				capabilities: { tools: {} },
				serverInfo: { name: 'tanstack-architecture-helper', version: '0.3.0' },
			},
		}
	}
	if (method === 'notifications/initialized' || method === 'initialized') {
		return null
	}
	if (method === 'tools/list') {
		return { jsonrpc: '2.0', id, result: { tools: TOOLS } }
	}
	if (method === 'tools/call') {
		const toolName = params?.name
		try {
			const structured = await callTool(toolName)
			return okResult(id, structured)
		} catch (error) {
			const text = error instanceof Error ? error.message : String(error)
			return {
				jsonrpc: '2.0',
				id,
				result: {
					content: [{ type: 'text', text }],
					isError: true,
				},
			}
		}
	}
	if (method === 'ping') {
		return { jsonrpc: '2.0', id, result: {} }
	}
	return errorResult(id, -32601, `Method not found: ${method}`)
}

let buffer = Buffer.alloc(0)

process.stdin.on('data', async (chunk) => {
	buffer = Buffer.concat([buffer, chunk])
	while (true) {
		const headerEnd = buffer.indexOf('\r\n\r\n')
		if (headerEnd < 0) return
		const header = buffer.slice(0, headerEnd).toString('utf8')
		const match = /Content-Length:\s*(\d+)/i.exec(header)
		if (!match) {
			buffer = buffer.slice(headerEnd + 4)
			continue
		}
		const length = Number(match[1])
		const bodyStart = headerEnd + 4
		if (buffer.length < bodyStart + length) return
		const body = buffer.slice(bodyStart, bodyStart + length).toString('utf8')
		buffer = buffer.slice(bodyStart + length)
		let message
		try {
			message = JSON.parse(body)
		} catch {
			continue
		}
		if (message.method && message.id === undefined) {
			await handleRequest(message)
			continue
		}
		const response = await handleRequest(message)
		if (response) writeMessage(response)
	}
})

process.stdin.on('end', () => process.exit(0))
