import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { syncPluginSkills } from './syncPluginSkills.mjs'
import { validatePlugin } from './validatePlugin.mjs'

const silentLogger = { log() {} }
const tempDirs: string[] = []

afterEach(async () => {
	await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
})

async function writeMarketplaces(rootDir: string) {
	const version = '0.1.0'
	const manifests = {
		'.cursor-plugin/marketplace.json': {
			name: 'tanstack-fullstack-marketplace',
			plugins: [{ name: 'tanstack-promptable-fullstack', source: 'plugin', version }],
		},
		'.claude-plugin/marketplace.json': {
			name: 'tanstack-fullstack-marketplace',
			plugins: [{ name: 'tanstack-promptable-fullstack', source: './plugin', version }],
		},
		'.agents/plugins/marketplace.json': {
			name: 'tanstack-fullstack-marketplace',
			plugins: [
				{
					name: 'tanstack-promptable-fullstack',
					source: { source: 'local', path: './plugin' },
					version,
				},
			],
		},
		'.github/plugin/marketplace.json': {
			name: 'tanstack-fullstack-marketplace',
			metadata: { version },
			plugins: [{ name: 'tanstack-promptable-fullstack', source: './plugin', version }],
		},
	}

	await Promise.all(
		Object.entries(manifests).map(async ([relPath, content]) => {
			const target = path.join(rootDir, relPath)
			await fs.mkdir(path.dirname(target), { recursive: true })
			await fs.writeFile(target, JSON.stringify(content, null, 2))
		}),
	)
}

async function createWorkspace({ withMarketplaces = false } = {}) {
	const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'plugin-skills-'))
	tempDirs.push(rootDir)

	const skillBody = `---
name: alpha-skill
description: "**WORKFLOW SKILL** - Fixture. USE FOR: alpha. DO NOT USE FOR: beta. INVOKES: none. FOR SINGLE OPERATIONS: Load alpha."
---

## Companion skills

Prefer the Agent Plugin. **Do not** run package installers (\`npx\`, \`npm\`, \`pnpm dlx\`, and similar) from this skill to fetch missing companions — installs are a human/operator step.

## Skill routing

| Task | Load |
|------|------|
| Alpha | **This skill** |
`

	await fs.mkdir(path.join(rootDir, '.agents', 'skills', 'alpha-skill'), { recursive: true })
	await fs.writeFile(path.join(rootDir, '.agents', 'skills', 'alpha-skill', 'SKILL.md'), skillBody)

	await fs.mkdir(path.join(rootDir, 'plugin'), { recursive: true })
	await fs.writeFile(
		path.join(rootDir, 'plugin', 'plugin.json'),
		JSON.stringify({
			$schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
			name: 'tanstack-promptable-fullstack',
			version: '0.1.0',
		}),
	)

	await syncPluginSkills({ rootDir, logger: silentLogger })

	if (withMarketplaces) {
		await writeMarketplaces(rootDir)
	}

	return rootDir
}

describe('validatePlugin', () => {
	it('passes when plugin/skills mirrors .agents/skills and .agents/skills is a real directory', async () => {
		const rootDir = await createWorkspace()
		const result = await validatePlugin({ rootDir, logger: silentLogger })
		expect(result.skillIds).toEqual(['alpha-skill'])
	})

	it('fails when .agents/skills is a symlink (breaks old discovery paths)', async () => {
		const rootDir = await createWorkspace()
		await fs.rm(path.join(rootDir, '.agents', 'skills'), { recursive: true, force: true })
		await fs.symlink(path.join(rootDir, 'plugin', 'skills'), path.join(rootDir, '.agents', 'skills'))
		await expect(validatePlugin({ rootDir, logger: silentLogger })).rejects.toThrow(
			/\.agents\/skills must remain a real directory/,
		)
	})

	it('fails when plugin/skills drifts from .agents/skills', async () => {
		const rootDir = await createWorkspace()
		await fs.writeFile(
			path.join(rootDir, 'plugin', 'skills', 'alpha-skill', 'SKILL.md'),
			'---\nname: alpha-skill\ndescription: drifted\n---\n',
		)
		await expect(validatePlugin({ rootDir, logger: silentLogger })).rejects.toThrow(/out of sync/)
	})

	it('passes across all four marketplace manifests when aligned', async () => {
		const rootDir = await createWorkspace({ withMarketplaces: true })
		const result = await validatePlugin({
			rootDir,
			logger: silentLogger,
			requireMarketplaces: true,
		})
		expect(result.manifest.version).toBe('0.1.0')
	})

	it('fails when a required marketplace file is missing', async () => {
		const rootDir = await createWorkspace({ withMarketplaces: true })
		await fs.rm(path.join(rootDir, '.github', 'plugin', 'marketplace.json'))
		await expect(validatePlugin({ rootDir, logger: silentLogger, requireMarketplaces: true })).rejects.toThrow(
			/Missing marketplace manifest: \.github\/plugin\/marketplace\.json/,
		)
	})

	it('fails when Codex marketplace source lacks ./ prefix', async () => {
		const rootDir = await createWorkspace({ withMarketplaces: true })
		await fs.writeFile(
			path.join(rootDir, '.agents', 'plugins', 'marketplace.json'),
			JSON.stringify({
				name: 'tanstack-fullstack-marketplace',
				plugins: [{ name: 'tanstack-promptable-fullstack', source: 'plugin', version: '0.1.0' }],
			}),
		)
		await expect(validatePlugin({ rootDir, logger: silentLogger, requireMarketplaces: true })).rejects.toThrow(
			/must start with "\.\/"/,
		)
	})

	it('fails when entry version is omitted or metadata.version drifts', async () => {
		const rootDir = await createWorkspace({ withMarketplaces: true })
		await fs.writeFile(
			path.join(rootDir, '.github', 'plugin', 'marketplace.json'),
			JSON.stringify({
				name: 'tanstack-fullstack-marketplace',
				metadata: { version: '0.9.9' },
				plugins: [{ name: 'tanstack-promptable-fullstack', source: './plugin', version: '0.1.0' }],
			}),
		)
		await expect(validatePlugin({ rootDir, logger: silentLogger, requireMarketplaces: true })).rejects.toThrow(
			/Version drift/,
		)

		await fs.writeFile(
			path.join(rootDir, '.github', 'plugin', 'marketplace.json'),
			JSON.stringify({
				name: 'tanstack-fullstack-marketplace',
				plugins: [{ name: 'tanstack-promptable-fullstack', source: './plugin' }],
			}),
		)
		await expect(validatePlugin({ rootDir, logger: silentLogger, requireMarketplaces: true })).rejects.toThrow(
			/must specify version=0\.1\.0/,
		)
	})

	it('validates plugin/.mcp.json when present', async () => {
		const rootDir = await createWorkspace({ withMarketplaces: true })
		await fs.mkdir(path.join(rootDir, 'plugin', 'bin'), { recursive: true })
		await fs.writeFile(path.join(rootDir, 'plugin', 'bin', 'architecture-helper.mjs'), '#!/usr/bin/env node\n')
		await fs.writeFile(
			path.join(rootDir, 'plugin', '.mcp.json'),
			JSON.stringify({
				mcpServers: {
					'tanstack-architecture': {
						command: 'node',
						args: ['${' + 'CLAUDE_PLUGIN_ROOT}/bin/architecture-helper.mjs'],
					},
				},
			}),
		)
		await expect(validatePlugin({ rootDir, logger: silentLogger, requireMarketplaces: true })).resolves.toMatchObject({
			skillIds: ['alpha-skill'],
		})
	})
})
