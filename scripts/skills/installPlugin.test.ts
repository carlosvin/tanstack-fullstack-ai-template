import { execFileSync, spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const scriptPath = path.resolve('scripts/skills/installPlugin.sh')
const tempDirs: string[] = []

afterEach(async () => {
	await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
})

async function makeTempDir(prefix: string) {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
	tempDirs.push(dir)
	return dir
}

async function writeExecutable(filePath: string, content: string) {
	await fs.writeFile(filePath, content, { mode: 0o755 })
}

function runInstaller(args: string[], envOverrides: Record<string, string | undefined>) {
	const env: Record<string, string> = {}
	for (const [k, v] of Object.entries(process.env)) {
		if (v !== undefined) env[k] = v
	}
	for (const [k, v] of Object.entries(envOverrides)) {
		if (v === undefined) delete env[k]
		else env[k] = v
	}
	return spawnSync('bash', [scriptPath, ...args], {
		env,
		encoding: 'utf8',
	})
}

describe('installPlugin.sh', () => {
	it('fails non-zero when an explicitly requested CLI is missing', async () => {
		const homeDir = await makeTempDir('install-home-')
		const emptyBin = await makeTempDir('install-empty-bin-')
		const gitDir = path.dirname(execFileSync('which', ['git'], { encoding: 'utf8' }).trim())

		const result = runInstaller(['--claude-only'], {
			HOME: homeDir,
			PATH: `${emptyBin}:${gitDir}:/bin:/usr/bin`,
		})

		expect(result.status).toBe(1)
		expect(result.stderr).toContain('claude CLI not found')
	})

	it('fails non-zero when a harness CLI exits non-zero (does not swallow errors)', async () => {
		const homeDir = await makeTempDir('install-home-')
		const stubBin = await makeTempDir('install-stub-bin-')
		await writeExecutable(path.join(stubBin, 'codex'), '#!/usr/bin/env bash\nexit 42\n')

		const result = runInstaller(['--codex-only'], {
			HOME: homeDir,
			PATH: `${stubBin}:${process.env.PATH ?? ''}`,
		})

		expect(result.status).toBe(1)
		expect(result.stderr).toContain('Codex plugin install failed')
	})

	it('runs copilot marketplace add and plugin install when stubbed on PATH', async () => {
		const homeDir = await makeTempDir('install-home-')
		const stubBin = await makeTempDir('install-stub-bin-')
		const logFile = path.join(homeDir, 'copilot.log')
		await writeExecutable(path.join(stubBin, 'copilot'), `#!/usr/bin/env bash\necho "$*" >> "${logFile}"\n`)

		const result = runInstaller(['--copilot-only'], {
			HOME: homeDir,
			PATH: `${stubBin}:${process.env.PATH ?? ''}`,
		})

		expect(result.status).toBe(0)
		const log = await fs.readFile(logFile, 'utf8')
		expect(log).toContain('plugin marketplace add carlosvin/tanstack-fullstack-ai-template')
		expect(log).toContain('plugin install tanstack-promptable-fullstack@tanstack-fullstack-marketplace')
	})

	it('rejects unsafe PLUGIN_INSTALL_DIR targets before deleting files', async () => {
		const homeDir = await makeTempDir('install-home-')
		const parentDir = path.join(homeDir, '.cursor', 'plugins', 'local')
		await fs.mkdir(path.join(parentDir, 'other-plugin'), { recursive: true })
		await fs.writeFile(path.join(parentDir, 'other-plugin', 'keep.txt'), 'safe')

		const badResult = runInstaller(['--cursor-only'], {
			HOME: homeDir,
			PLUGIN_INSTALL_DIR: parentDir,
		})

		expect(badResult.status).toBe(1)
		expect(badResult.stderr).toContain('must end with')
		expect(await fs.readFile(path.join(parentDir, 'other-plugin', 'keep.txt'), 'utf8')).toBe('safe')
	})

	it('stages full plugin tree (including .mcp.json and 6 skills) for --cursor-only and --opencode-only', async () => {
		const homeDir = await makeTempDir('install-home-')

		const cursorResult = runInstaller(['--cursor-only'], { HOME: homeDir })
		expect(cursorResult.status).toBe(0)
		const cursorTarget = path.join(homeDir, '.cursor', 'plugins', 'local', 'tanstack-promptable-fullstack')
		expect(await fs.stat(path.join(cursorTarget, 'plugin.json'))).toBeTruthy()
		expect(await fs.stat(path.join(cursorTarget, 'mcp.json'))).toBeTruthy()
		expect(await fs.stat(path.join(cursorTarget, '.mcp.json'))).toBeTruthy()
		expect((await fs.readdir(path.join(cursorTarget, 'skills'))).length).toBe(6)

		const openCodeResult = runInstaller(['--opencode-only'], { HOME: homeDir })
		expect(openCodeResult.status).toBe(0)
		expect(openCodeResult.stdout).toContain('Staged OpenCode')
		expect(openCodeResult.stdout).not.toContain('Installed OpenCode')
		const openCodeTarget = path.join(homeDir, '.agents', 'plugins', 'tanstack-promptable-fullstack')
		expect(await fs.stat(path.join(openCodeTarget, 'plugin.json'))).toBeTruthy()
	})

	it('fetches non-main PLUGIN_INSTALL_REF from git remote rather than failing or using local checkout', async () => {
		const workDir = await makeTempDir('install-git-work-')
		const bareRepo = await makeTempDir('install-git-bare-')
		const homeDir = await makeTempDir('install-home-')

		execFileSync('git', ['init', '--bare', bareRepo])
		execFileSync('git', ['init', '-b', 'main', workDir])
		execFileSync('git', ['-C', workDir, 'config', 'user.email', 'test@example.com'])
		execFileSync('git', ['-C', workDir, 'config', 'user.name', 'Test'])

		await fs.mkdir(path.join(workDir, 'plugin'), { recursive: true })
		await fs.writeFile(
			path.join(workDir, 'plugin', 'plugin.json'),
			JSON.stringify({ name: 'tanstack-promptable-fullstack', version: '0.1.0' }),
		)
		execFileSync('git', ['-C', workDir, 'add', '.'])
		execFileSync('git', ['-C', workDir, 'commit', '-m', 'init'])
		execFileSync('git', ['-C', workDir, 'push', bareRepo, 'main'])

		execFileSync('git', ['-C', workDir, 'checkout', '-b', 'feature/test-ref'])
		await fs.writeFile(
			path.join(workDir, 'plugin', 'plugin.json'),
			JSON.stringify({ name: 'tanstack-promptable-fullstack', version: '9.9.9' }),
		)
		execFileSync('git', ['-C', workDir, 'add', '.'])
		execFileSync('git', ['-C', workDir, 'commit', '-m', 'bump on branch'])
		execFileSync('git', ['-C', workDir, 'push', bareRepo, 'feature/test-ref'])

		const result = runInstaller(['--cursor-only'], {
			HOME: homeDir,
			PLUGIN_INSTALL_REPO: bareRepo,
			PLUGIN_INSTALL_REF: 'feature/test-ref',
		})

		expect(result.status).toBe(0)
		const staged = JSON.parse(
			await fs.readFile(
				path.join(homeDir, '.cursor', 'plugins', 'local', 'tanstack-promptable-fullstack', 'plugin.json'),
				'utf8',
			),
		)
		expect(staged.version).toBe('9.9.9')
	})

	it('errors cleanly when HOME is unset and no target override is set', async () => {
		const result = runInstaller(['--cursor-only'], {
			HOME: undefined,
			PLUGIN_INSTALL_DIR: undefined,
		})
		expect(result.status).toBe(1)
		expect(result.stderr).toContain('HOME is not set')
	})
})
