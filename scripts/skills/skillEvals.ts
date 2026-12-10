import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getSkillPaths } from './validateSkills.mjs'

/** Static app↔skill checks. Vitest runs them in `skillEvals.test.ts`. */

export type SkillEvalResult = { pass: true } | { pass: false; message: string; files?: string[] }

export type SkillEval = {
	id: string
	skill: string
	description: string
	run: () => Promise<SkillEvalResult>
}

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const PROCESS_ENV_ALLOWED = new Set(['src/env/webEnv.server.ts', 'instrument.env.mts'])

const PROCESS_ENV_ALLOWED_PREFIXES = ['e2e/', 'playwright.config.ts', 'instrument.env.test.ts']

const ARCHITECTURE_VENDOR_FORBIDDEN = [
	/\bMantine\b/i,
	/@mantine\//,
	/\bpino\b/i,
	/\bSentry\b/,
	/TextInput/,
	/useDebouncedCallback/,
	/react-markdown/,
	/remark-gfm/,
	/\bBiome\b/,
]

/**
 * Concrete LLM provider names, env keys, and `@tanstack/ai-<provider>` packages.
 * These providers are *allowed* in the app (`reference-tech-stack` / AGENTS.md §8 / `adapter.ts`);
 * they must not be *pinned* in architecture-skill prose (use `AIAdapterService` + `@tanstack/ai-*` instead).
 */
const ARCHITECTURE_SKILL_LLM_PROVIDER_PINS = [
	/\bGemini\b/,
	/\bOpenAI\b/,
	/\bAnthropic\b/,
	/\bOpenRouter\b/,
	/\bOllama\b/,
	/\bGroq\b/,
	/\bGrok\b/,
	/\bAzure OpenAI\b/,
	/GEMINI_/,
	/GOOGLE_API_KEY/,
	/OPENAI_API_KEY/,
	/OPENAI_BASE_URL/,
	/OPENAI_MODEL/,
	/ANTHROPIC_/,
	/AZURE_OPENAI_/,
	/OPENROUTER_/,
	/NETLIFY_AI_GATEWAY_/,
	/@tanstack\/ai-gemini/,
	/@tanstack\/ai-openai/,
	/@tanstack\/ai-anthropic/,
	/@tanstack\/ai-openrouter/,
	/@tanstack\/ai-ollama/,
	/@tanstack\/ai-groq/,
	/@tanstack\/ai-grok/,
]

async function walkFiles(
	dir: string,
	options: { extensions?: string[] | null; ignoreDirs?: Set<string> } = {},
): Promise<string[]> {
	const { extensions = null, ignoreDirs = new Set(['node_modules', '.output', 'dist', '.git']) } = options
	const results = []

	async function walk(currentDir) {
		const entries = await fs.readdir(currentDir, { withFileTypes: true })
		for (const entry of entries) {
			const fullPath = path.join(currentDir, entry.name)
			if (entry.isDirectory()) {
				if (!ignoreDirs.has(entry.name)) {
					await walk(fullPath)
				}
				continue
			}
			if (extensions && !extensions.some((ext) => entry.name.endsWith(ext))) {
				continue
			}
			results.push(fullPath)
		}
	}

	await walk(dir)
	return results
}

function relative(rootDir: string, filePath: string) {
	return path.relative(rootDir, filePath).split(path.sep).join('/')
}

function isProcessEnvAllowed(relativePath: string) {
	if (PROCESS_ENV_ALLOWED.has(relativePath)) return true
	return PROCESS_ENV_ALLOWED_PREFIXES.some((prefix) => relativePath.startsWith(prefix) || relativePath.endsWith(prefix))
}

async function readText(filePath: string) {
	return fs.readFile(filePath, 'utf8')
}

async function readChatToolSource(rootDir: string, chatRoute: string) {
	if (
		/import\s*\{\s*getChatTools\s*\}\s*from\s*['"]@\/services\/ai\/chatTools\.server['"]/.test(chatRoute) &&
		/const tools\s*=\s*getChatTools\(promptConcept,\s*sharedPromptAutoRun\)/.test(chatRoute) &&
		/chat\(\{[\s\S]*?\btools\s*,/.test(chatRoute)
	) {
		try {
			return await readText(path.join(rootDir, 'src/services/ai/chatTools.server.ts'))
		} catch (error) {
			if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return ''
			throw error
		}
	}
	return chatRoute
}

/** Remove import/export statements that are type-only (erased at compile time). */
function stripTypeOnlyImports(content: string) {
	let result = content
	// import type Foo from '...' | import type { Foo } from '...'
	result = result.replace(/import\s+type\s[^;]+;?/g, '')
	// export type { Foo } from '...'
	result = result.replace(/export\s+type\s[^;]+;?/g, '')
	// import { type A, type B } from '...' — all bindings are type-only
	result = result.replace(/import\s*\{([^}]+)\}\s*from\s*['"][^'"]*['"];?/g, (match, inner) => {
		const bindings = inner
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
		if (bindings.length > 0 && bindings.every((b) => /^type\s/.test(b))) {
			return ''
		}
		return match
	})
	// export { type A, type B } from '...' — all bindings are type-only
	result = result.replace(/export\s*\{([^}]+)\}\s*from\s*['"][^'"]*['"];?/g, (match, inner) => {
		const bindings = inner
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
		if (bindings.length > 0 && bindings.every((b) => /^type\s/.test(b))) {
			return ''
		}
		return match
	})
	return result
}

async function collectMatches(rootDir: string, files: string[], pattern: RegExp | string) {
	const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'g')
	const matches = []
	for (const filePath of files) {
		const content = await readText(filePath)
		if (regex.test(content)) {
			matches.push(relative(rootDir, filePath))
			regex.lastIndex = 0
		}
	}
	return matches
}

function fail(message: string, files: string[] = []): SkillEvalResult {
	return { pass: false, message, files }
}

function pass(): SkillEvalResult {
	return { pass: true }
}

const UX_MISSING_CHOICE = /\b(not clear|unclear|does not choose|do not choose|no choice|no answer|without an answer)\b/i
const UX_PRESCRIBED_EXPERIENCE =
	/\b(?:default to|fall back to|falls back to|choose|chooses|pick|picks|use|uses|select|selects)\s+\*{0,2}(side|prompt-first|agentic)\b|\b(side|prompt-first|agentic)\b[^\n.]{0,40}\bis the default\b|\b(side|prompt-first|agentic)\*\*\s*\(default\)/i

/** Sentences that name one experience when the choice is missing, excluding the ask-and-wait instruction. */
export function silentUxChoiceSentences(text: string) {
	return text.split(/\n|(?<=[.!?])\s+/).filter((sentence) => {
		if (!UX_MISSING_CHOICE.test(sentence) || !UX_PRESCRIBED_EXPERIENCE.test(sentence)) return false
		return !/\bask\b/i.test(sentence) && !/\bdo not pick\b/i.test(sentence)
	})
}

/** Violations of the "ask which UX and wait" contract. */
export function uxChoiceViolations({
	architecture,
	promptable,
	agentic,
}: {
	architecture: string
	promptable: string
	agentic: string
}): string[] {
	const violations: string[] = []
	const choose = architecture.split('## Choose a UX')[1]?.split('\n## ')[0] ?? ''
	if (!choose) {
		violations.push('Architecture skill must include Choose a UX')
	} else {
		const rows = choose.split('\n').filter((line) => line.startsWith('|'))
		const expectRow = (experience: string, skillId: string) => {
			const row = rows.find((line) => line.includes(`**${experience}**`))
			if (!row?.includes(`**\`${skillId}\`**`)) {
				violations.push(`Choose a UX must send ${experience} to ${skillId}`)
			}
		}
		expectRow('side', 'promptable-ux')
		expectRow('prompt-first', 'promptable-ux')
		expectRow('agentic', 'agentic-ux')
		if (!/keep that declaration/.test(choose)) {
			violations.push('Choose a UX must keep an already declared PROMPT_CONCEPT')
		}
		if (!/ask which of the three[\s\S]{0,160}wait/.test(choose) || !/Do not pick one/.test(choose)) {
			violations.push('Choose a UX must ask which of the three and wait, and must not pick one')
		}
	}

	const texts = [
		['Architecture skill', architecture],
		['promptable-ux', promptable],
		['agentic-ux', agentic],
	] as const
	for (const [name, text] of texts) {
		for (const sentence of silentUxChoiceSentences(text)) {
			violations.push(`${name} chooses an experience when the choice is missing: ${sentence.trim()}`)
		}
		if (!/not clear which user experience/.test(text) || !/ask which of the three[\s\S]{0,160}wait/.test(text)) {
			violations.push(`${name} must ask which of the three and wait when it is not clear`)
		}
	}
	if (!/Do not pick one/.test(promptable)) {
		violations.push('promptable-ux must not pick one when it is not clear')
	}
	if (!/Do not build this shell as a fallback/.test(agentic)) {
		violations.push('agentic-ux must not build the shell as a fallback')
	}
	return violations
}

/** Required Sentry JS v11 `dataCollection` opt-outs (observability-and-env invariant #6). */
const SENTRY_PRIVACY_OPT_OUTS: Array<{ id: string; pattern: RegExp; message: string }> = [
	{ id: 'userInfo', pattern: /userInfo\s*:\s*false/, message: 'must set dataCollection.userInfo: false' },
	{ id: 'cookies', pattern: /cookies\s*:\s*false/, message: 'must set dataCollection.cookies: false' },
	{
		id: 'httpBodies',
		pattern: /httpBodies\s*:\s*\[\s*\]/,
		message: 'must disable automatic HTTP body collection (httpBodies: [])',
	},
	{
		id: 'genAI',
		pattern: /genAI\s*:\s*\{\s*inputs\s*:\s*false\s*,\s*outputs\s*:\s*false\s*\}/,
		message: 'must set dataCollection.genAI: { inputs: false, outputs: false }',
	},
	{
		id: 'mcp',
		pattern: /mcp\s*:\s*\{\s*inputs\s*:\s*false\s*,\s*outputs\s*:\s*false\s*\}/,
		message: 'must set dataCollection.mcp: { inputs: false, outputs: false }',
	},
	{
		id: 'databaseQueryData',
		pattern: /databaseQueryData\s*:\s*false/,
		message: 'must set dataCollection.databaseQueryData: false',
	},
]

/** Violations of the privacy-first Sentry `dataCollection` contract in one source blob. */
export function sentryPrivacyCollectionViolations(source: string, label: string): string[] {
	const violations: string[] = []
	if (/sendDefaultPii\s*:\s*true/.test(source) && label.includes('instrument.shared')) {
		violations.push(`${label} must not set sendDefaultPii: true`)
	}
	if (!/dataCollection\s*:/.test(source)) {
		violations.push(`${label} must set an explicit dataCollection block`)
		return violations
	}
	for (const optOut of SENTRY_PRIVACY_OPT_OUTS) {
		if (!optOut.pattern.test(source)) {
			violations.push(`${label} ${optOut.message}`)
		}
	}
	return violations
}

export function createSkillEvals(rootDir = defaultRootDir): SkillEval[] {
	return [
		{
			id: 'observability-process-env-centralized',
			skill: 'observability-and-env',
			description: 'process.env is read only in src/env/*.ts and instrument.env.mts',
			async run() {
				const srcFiles = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx', '.mts'] })
				const violations = []
				for (const filePath of srcFiles) {
					const rel = relative(rootDir, filePath)
					if (isProcessEnvAllowed(rel)) continue
					const content = await readText(filePath)
					if (/process\.env\b/.test(content)) {
						violations.push(rel)
					}
				}
				return violations.length === 0 ? pass() : fail('Unexpected process.env reads in application code', violations)
			},
		},
		{
			id: 'observability-no-window-env',
			skill: 'observability-and-env',
			description: 'No window.__ENV__ global in src/',
			async run() {
				const srcFiles = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx'] })
				const matches = await collectMatches(rootDir, srcFiles, /window\.__ENV__/)
				return matches.length === 0 ? pass() : fail('window.__ENV__ found', matches)
			},
		},
		{
			id: 'observability-logger-no-process-env',
			skill: 'observability-and-env',
			description: 'Logger factories do not read process.env',
			async run() {
				const files = ['src/utils/logger.ts', 'src/utils/serverLogger.ts'].map((f) => path.join(rootDir, f))
				const matches = await collectMatches(rootDir, files, /process\.env\b/)
				return matches.length === 0 ? pass() : fail('Logger modules read process.env', matches)
			},
		},
		{
			id: 'observability-instrument-bootstrap',
			skill: 'observability-and-env',
			description: 'instrument.*.mts bootstrap files exist and build emits .mjs',
			async run() {
				const required = [
					'instrument.env.shared.mts',
					'instrument.env.mts',
					'instrument.shared.mts',
					'instrument.server.mts',
					'tsconfig.instrument.json',
				]
				const missing = []
				for (const file of required) {
					try {
						await fs.access(path.join(rootDir, file))
					} catch {
						missing.push(file)
					}
				}
				if (missing.length > 0) {
					return fail('Missing instrument bootstrap files', missing)
				}
				const pkg = JSON.parse(await readText(path.join(rootDir, 'package.json')))
				if (!pkg.scripts?.build?.includes('tsconfig.instrument.json')) {
					return fail('package.json build script must compile instrument files')
				}
				return pass()
			},
		},
		{
			id: 'observability-sentry-privacy-first',
			skill: 'observability-and-env',
			description:
				'Sentry init opts out of automatic PII (no sendDefaultPii: true; explicit privacy-first dataCollection)',
			async run() {
				const instrument = await readText(path.join(rootDir, 'instrument.shared.mts'))
				const skill = await readText(path.join(rootDir, '.agents/skills/observability-and-env/SKILL.md'))
				const violations = [
					...sentryPrivacyCollectionViolations(instrument, 'instrument.shared.mts'),
					...sentryPrivacyCollectionViolations(skill, 'observability-and-env skill'),
				]
				if (!/Privacy-first error tracking/i.test(skill)) {
					violations.push('observability-and-env skill must keep the Privacy-first error tracking invariant')
				}
				return violations.length === 0 ? pass() : fail('Sentry privacy-first contract violated', violations)
			},
		},
		{
			id: 'observability-web-env-middleware',
			skill: 'observability-and-env',
			description: 'webEnvMiddleware is registered globally in start.ts',
			async run() {
				const start = await readText(path.join(rootDir, 'src/start.ts'))
				if (!/webEnvMiddleware/.test(start) || !/requestMiddleware:\s*\[webEnvMiddleware\]/.test(start)) {
					return fail('src/start.ts must register webEnvMiddleware in requestMiddleware')
				}
				return pass()
			},
		},
		{
			id: 'observability-browser-shell-loader',
			skill: 'observability-and-env',
			description: 'Root route loads getBrowserShellSession once and exposes it to the loader',
			async run() {
				const root = await readText(path.join(rootDir, 'src/routes/__root.tsx'))
				if (!/getBrowserShellSession\s*\(/.test(root)) {
					return fail('src/routes/__root.tsx must call getBrowserShellSession()')
				}
				if (!/context\.shellSession/.test(root) && !/loader:[\s\S]*getBrowserShellSession\s*\(/.test(root)) {
					return fail(
						'src/routes/__root.tsx must expose shellSession to the loader (beforeLoad context or a loader call)',
					)
				}
				return pass()
			},
		},
		{
			id: 'observability-no-client-env-imports',
			skill: 'observability-and-env',
			description:
				'Client-shared modules (components, routes, schemas, constants, types) do not statically import src/env/** server modules',
			async run() {
				const clientSharedZones = ['src/components', 'src/routes', 'src/services/schemas', 'src/constants', 'src/types']
				const violations = []
				for (const zone of clientSharedZones) {
					let files: string[]
					try {
						files = await walkFiles(path.join(rootDir, zone), { extensions: ['.ts', '.tsx'] })
					} catch {
						continue // zone does not exist in this workspace
					}
					for (const filePath of files) {
						const rel = relative(rootDir, filePath)
						if (rel.startsWith('src/routes/api/')) continue // API routes are server-only handlers
						if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx') || rel.endsWith('.spec.ts')) continue
						const content = await readText(filePath)
						// Type-only imports/exports are erased at compile time and cannot leak into the bundle.
						const valueCode = stripTypeOnlyImports(content)
						if (/(?:from|import)\s*\(?\s*['"][^'"]*\/env\//.test(valueCode)) {
							violations.push(rel)
						}
					}
				}
				return violations.length === 0
					? pass()
					: fail(
							'Client-shared modules must not import src/env/** (server-only). Browser-safe env schemas live in src/services/schemas/shellSession.ts',
							violations,
						)
			},
		},
		{
			id: 'architecture-no-db-in-routes',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'Route files do not import repositories, MongoDB, or process.env',
			async run() {
				const routeFiles = await walkFiles(path.join(rootDir, 'src/routes'), { extensions: ['.ts', '.tsx'] })
				const forbidden = /getRepository|mongodb|process\.env|\/repository\//
				const violations = []
				for (const filePath of routeFiles) {
					const content = await readText(filePath)
					if (forbidden.test(content)) {
						violations.push(relative(rootDir, filePath))
					}
				}
				return violations.length === 0 ? pass() : fail('Route files import DB/repo/env directly', violations)
			},
		},
		{
			id: 'architecture-server-fn-centralized',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'createServerFn is defined only in serverFns.ts',
			async run() {
				const srcFiles = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx'] })
				const violations = []
				for (const filePath of srcFiles) {
					const rel = relative(rootDir, filePath)
					if (rel === 'src/services/api/serverFns.ts' || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) {
						continue
					}
					const content = await readText(filePath)
					if (/createServerFn\s*\(/.test(content)) {
						violations.push(rel)
					}
				}
				return violations.length === 0 ? pass() : fail('createServerFn defined outside serverFns.ts', violations)
			},
		},
		{
			id: 'architecture-mongo-repo-parse',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'MongoRepository validates outbound documents with repo parsers (no casts)',
			async run() {
				const repoDir = path.join(rootDir, 'src/services/repository')
				let files: string[]
				try {
					files = await walkFiles(repoDir, { extensions: ['.ts'] })
				} catch {
					return fail('Missing src/services/repository')
				}
				const sources = new Map()
				const castFiles = []
				for (const filePath of files) {
					const rel = relative(rootDir, filePath)
					if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue
					const content = await readText(filePath)
					sources.set(rel, content)
					if (/as Promise<TaskRepo/.test(content) || /as TaskRepo/.test(content)) {
						castFiles.push(rel)
					}
				}
				if (castFiles.length > 0) {
					return fail('Mongo repository modules must not cast Mongo results to TaskRepo', castFiles)
				}
				const task = sources.get('src/services/repository/mongoTaskRepository.server.ts')
				const user = sources.get('src/services/repository/mongoUserRepository.server.ts')
				const legacy = sources.get('src/services/repository/mongoRepository.server.ts')
				if (task && user) {
					if (!/parseTaskRepoList/.test(task) || !/parseDistinctValues/.test(task)) {
						return fail('mongoTaskRepository.server.ts must use parseTaskRepoList / parseDistinctValues')
					}
					if (!/parseUserProfileRepoOrNull/.test(user)) {
						return fail('mongoUserRepository.server.ts must use parseUserProfileRepoOrNull')
					}
					return pass()
				}
				if (!legacy || !/parseTaskRepoList/.test(legacy) || !/parseUserProfileRepoOrNull/.test(legacy)) {
					return fail('mongoRepository.server.ts must use parseTaskRepoList / parseUserProfileRepoOrNull')
				}
				if (!/parseDistinctValues/.test(legacy)) {
					return fail('mongoRepository.server.ts must parse distinct values with parseDistinctValues')
				}
				return pass()
			},
		},
		{
			id: 'architecture-trust-boundary-parse',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'Untrusted I/O uses Schema.parse / validateSearch; no hand-rolled tuple .find parsers for closed vocabularies',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const skillMdPath = path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md')
				try {
					await fs.access(skillMdPath)
				} catch {
					return pass()
				}
				const skillMd = await readText(skillMdPath)
				if (!/Trust boundaries/.test(skillMd)) {
					return fail('Architecture skill must document Trust boundaries')
				}
				if (!/validateSearch/.test(skillMd) || !/Schema\.parse/.test(skillMd)) {
					return fail('Architecture skill must name validateSearch and Schema.parse at trust boundaries')
				}
				if (!/Array\.find/.test(skillMd) && !/hand-rolled/.test(skillMd)) {
					return fail('Architecture skill must reject hand-rolled Array.find parsers')
				}

				const optionsPath = path.join(rootDir, 'src/constants/options.ts')
				try {
					const options = await readText(optionsPath)
					if (/TASK_STATUSES\.find/.test(options) || /function parseTaskStatus/.test(options)) {
						return fail('options.ts must not hand-roll status parsers; use schema .parse()')
					}
				} catch {
					// App-only fixtures may omit constants.
				}

				const tasksPagePath = path.join(rootDir, 'src/components/TasksPage/TasksPage.tsx')
				try {
					const tasksPage = await readText(tasksPagePath)
					if (
						!/OptionalTaskStatusSchema\.parse/.test(tasksPage) ||
						!/OptionalTaskPrioritySchema\.parse/.test(tasksPage)
					) {
						return fail(
							'TasksPage must parse Select values with OptionalTaskStatusSchema.parse / OptionalTaskPrioritySchema.parse',
						)
					}
				} catch {
					// App-only fixtures may omit pages.
				}

				const seedPath = path.join(rootDir, 'src/services/repository/seedRepository.ts')
				try {
					const seed = await readText(seedPath)
					if (!/parseTaskRepoList/.test(seed) || !/UserProfileRepoSchema\.array\(\)\.parse/.test(seed)) {
						return fail('seedRepository must Schema.parse seed documents at the repository boundary')
					}
					if (!/parseDistinctValues/.test(seed)) {
						return fail('seedRepository must Schema.parse distinct values at the repository boundary')
					}
				} catch {
					// App-only fixtures may omit seed.
				}

				const jwtPath = path.join(rootDir, 'src/utils/jwt.server.ts')
				try {
					const jwt = await readText(jwtPath)
					if (!/JwtIdentityClaimsSchema\.parse/.test(jwt) || !/UserIdentitySchema\.parse/.test(jwt)) {
						return fail('jwt.server.ts must Schema.parse JWT claims into UserIdentity')
					}
					if (/as string\[\]/.test(jwt)) {
						return fail('jwt.server.ts must not cast JWT groups with as string[]')
					}
				} catch {
					// App-only fixtures may omit jwt helpers.
				}

				const taskFormPath = path.join(rootDir, 'src/components/TaskForm/TaskForm.tsx')
				try {
					const taskForm = await readText(taskFormPath)
					if (!/TaskInputSchema\.parse/.test(taskForm)) {
						return fail('TaskForm must Schema.parse submitted values with TaskInputSchema')
					}
				} catch {
					// App-only fixtures may omit forms.
				}

				return pass()
			},
		},
		{
			id: 'architecture-url-recoverable-state',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'Page state is recoverable from URL path/search params; page components avoid useState/useEffect overuse',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const skillMdPath = path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md')
				try {
					const skillMd = await readText(skillMdPath)
					if (!/URL-Recoverable State/.test(skillMd) || !/code smell/i.test(skillMd)) {
						return fail(
							'Architecture skill must document URL-Recoverable State and flag useState/useEffect overuse as a code smell',
						)
					}
				} catch {
					// App-only fixtures may omit skill markdown.
				}

				const pageComponents = [
					'src/components/DashboardPage/DashboardPage.tsx',
					'src/components/TasksPage/TasksPage.tsx',
					'src/components/TaskDetailPage/TaskDetailPage.tsx',
					'src/components/EditTaskPage/EditTaskPage.tsx',
					'src/components/NewTaskPage/NewTaskPage.tsx',
					'src/components/TaskForm/TaskForm.tsx',
				]
				const hookViolations = []
				for (const rel of pageComponents) {
					try {
						const content = await readText(path.join(rootDir, rel))
						if (/\buseState\b|\buseEffect\b/.test(content)) {
							hookViolations.push(rel)
						}
					} catch {
						// App-only fixtures may omit page components.
					}
				}
				if (hookViolations.length > 0) {
					return fail(
						'Page and form components must be prop-driven and recover state from URL without useState/useEffect',
						hookViolations,
					)
				}

				const schemasPath = path.join(rootDir, 'src/services/schemas/schemas.ts')
				try {
					const schemas = await readText(schemasPath)
					if (/TasksListSearchSchema/.test(schemas) && !/bulkStatus:/.test(schemas)) {
						return fail(
							'TasksListSearchSchema must include bulkStatus so bulk action state is recoverable from the URL',
						)
					}
				} catch {
					// App-only fixtures may omit schemas.
				}

				return pass()
			},
		},
		{
			id: 'architecture-outbound-tool-mapping',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'serverFns maps repository rows through toToolTask / toToolUserProfile',
			async run() {
				const serverFns = await readText(path.join(rootDir, 'src/services/api/serverFns.ts'))
				if (!/toToolTask/.test(serverFns) || !/toToolUserProfile/.test(serverFns)) {
					return fail('serverFns.ts must map repository output through tools-layer parsers')
				}
				return pass()
			},
		},
		{
			id: 'architecture-assignee-options-tool',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'getAssigneeOptions server fn has a matching AI tool and is wired into /api/chat',
			async run() {
				const serverFns = await readText(path.join(rootDir, 'src/services/api/serverFns.ts'))
				if (!/export const getAssigneeOptions = createServerFn/.test(serverFns)) {
					return pass()
				}
				const tools = await readText(path.join(rootDir, 'src/services/ai/tools.ts'))
				const chat = await readText(path.join(rootDir, 'src/routes/api/chat.ts'))
				if (!/getAssigneeOptionsTool/.test(tools) || !/name:\s*'getAssigneeOptions'/.test(tools)) {
					return fail('tools.ts must define getAssigneeOptionsTool for the getAssigneeOptions server fn')
				}
				const toolSource = await readChatToolSource(rootDir, chat)
				const dataToolsMatch = toolSource.match(/const (?:dataTools|readOnlyTools)\s*=\s*\[([\s\S]*?)\]/)
				if (!dataToolsMatch || !/\bgetAssigneeOptionsTool\b/.test(dataToolsMatch[1])) {
					return fail('api/chat.ts must register getAssigneeOptionsTool in its shared data or read-only tools')
				}
				return pass()
			},
		},
		{
			id: 'architecture-no-context-casts',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'Handlers do not cast middleware context',
			async run() {
				const files = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx'] })
				const violations = []
				const forbidden = /context\s+as\s+|getShellAuthContext|accessTicketFrom/
				for (const filePath of files) {
					const rel = relative(rootDir, filePath)
					if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue
					const content = await readText(filePath)
					if (forbidden.test(content)) {
						violations.push(rel)
					}
				}
				return violations.length === 0 ? pass() : fail('Context casts or runtime context guards found', violations)
			},
		},
		{
			id: 'architecture-ai-gating',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'Chat UI is gated on getAIAvailability in root loader and AppLayout',
			async run() {
				const root = await readText(path.join(rootDir, 'src/routes/__root.tsx'))
				const layout = await readText(path.join(rootDir, 'src/components/AppLayout/AppLayout.tsx'))
				if (!/getAIAvailability\s*\(/.test(root)) {
					return fail('__root.tsx loader must call getAIAvailability()')
				}
				if (!/aiAvailable/.test(layout)) {
					return fail('AppLayout must gate prompt UI on aiAvailable')
				}
				if (!/PromptChatProvider/.test(layout) || !/ChatDrawer/.test(layout) || !/PromptBar/.test(layout)) {
					return fail(
						'AppLayout must mount PromptChatProvider and both side (ChatDrawer) and prompt-first (PromptBar) shells',
					)
				}
				return pass()
			},
		},
		{
			id: 'architecture-three-ux-seams',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'All 3 UX modes (side, prompt-first, agentic) are wired across the 4 seams: shellSession, AppLayout, routes/index.tsx, and routes/api/chat.ts',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				try {
					const archSkill = await readText(
						path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
					)
					if (!/Tri-modal UX architecture/i.test(archSkill) || !/Per-entity 3-UX checklist/i.test(archSkill)) {
						return fail(
							'Architecture skill must document Tri-modal UX architecture (4 seams) and the Per-entity 3-UX checklist',
						)
					}
				} catch {
					// App-only fixtures may omit skill markdown.
				}

				const shellSessionPath = path.join(rootDir, 'src/services/schemas/shellSession.ts')
				try {
					const shellSession = await readText(shellSessionPath)
					if (
						!/PromptConceptSchema/.test(shellSession) ||
						!/'side'/.test(shellSession) ||
						!/'prompt-first'/.test(shellSession) ||
						!/'agentic'/.test(shellSession) ||
						!/promptConcept:\s*PromptConceptSchema/.test(shellSession)
					) {
						return fail(
							'shellSession.ts must define PromptConceptSchema with side, prompt-first, and agentic and expose promptConcept on ShellSessionSchema',
							['src/services/schemas/shellSession.ts'],
						)
					}
				} catch {
					// App-only fixtures may omit shellSession.ts.
				}

				const homeRoutePath = path.join(rootDir, 'src/routes/index.tsx')
				try {
					const homeRoute = await readText(homeRoutePath)
					if (
						!/Record<PromptConcept/.test(homeRoute) ||
						!/satisfies\s+Record<PromptConcept/.test(homeRoute) ||
						!/side:/.test(homeRoute) ||
						!/'prompt-first':/.test(homeRoute) ||
						!/agentic:/.test(homeRoute)
					) {
						return fail(
							'src/routes/index.tsx must exhaustively map all 3 PromptConcept values with Record<PromptConcept, ...>',
							['src/routes/index.tsx'],
						)
					}
				} catch {
					// App-only fixtures may omit routes/index.tsx.
				}

				const layoutPath = path.join(rootDir, 'src/components/AppLayout/AppLayout.tsx')
				try {
					const layout = await readText(layoutPath)
					if (
						!/shellSession\.promptConcept/.test(layout) ||
						!/AgenticChatProvider/.test(layout) ||
						!/AgenticShell/.test(layout) ||
						!/PromptChatProvider/.test(layout) ||
						!/ChatDrawer/.test(layout) ||
						!/PromptBar/.test(layout)
					) {
						return fail(
							'AppLayout.tsx must select shellSession.promptConcept and wire AgenticChatProvider + AgenticShell for agentic and PromptChatProvider + ChatDrawer / PromptBar for side and prompt-first',
							['src/components/AppLayout/AppLayout.tsx'],
						)
					}
				} catch {
					// App-only fixtures may omit AppLayout.tsx.
				}

				const chatRoutePath = path.join(rootDir, 'src/routes/api/chat.ts')
				try {
					const chatRoute = await readText(chatRoutePath)
					const toolSource = await readChatToolSource(rootDir, chatRoute)
					if (
						!/promptConcept/.test(chatRoute) ||
						!/PROMPT_FIRST_LAYOUT/.test(chatRoute) ||
						!/SIDE_LAYOUT/.test(chatRoute) ||
						!/AGENTIC_SYSTEM_PROMPT/.test(chatRoute) ||
						!/showTasksViewTool/.test(toolSource) ||
						!/navigateToolDef/.test(toolSource)
					) {
						return fail(
							'src/routes/api/chat.ts must select promptConcept and branch system prompts and tools across side, prompt-first, and agentic',
							['src/routes/api/chat.ts'],
						)
					}
				} catch {
					// App-only fixtures may omit chat.ts.
				}

				const chatThreadPath = path.join(rootDir, 'src/components/PromptChat/ChatThread.tsx')
				try {
					const chatThread = await readText(chatThreadPath)
					if (!/AgenticMessageItems/.test(chatThread)) {
						return fail(
							'ChatThread.tsx must reuse AgenticMessageItems from AgenticThread so side and prompt-first extend the core agentic chat surface',
							['src/components/PromptChat/ChatThread.tsx'],
						)
					}
				} catch {
					// App-only fixtures may omit ChatThread.tsx.
				}

				const promptChatPath = path.join(rootDir, 'src/components/PromptChat/PromptChatContext.tsx')
				try {
					const promptChat = await readText(promptChatPath)
					if (!/useInlineDetailViews/.test(promptChat)) {
						return fail(
							'PromptChatContext.tsx must own useInlineDetailViews so opened A2UI details survive route remounts with the conversation',
							['src/components/PromptChat/PromptChatContext.tsx'],
						)
					}
				} catch {
					// App-only fixtures may omit PromptChatContext.tsx.
				}

				return pass()
			},
		},
		{
			id: 'architecture-traceability-context',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'Writes pass TraceabilityContext; repos persist createdBy/lastModifiedBy',
			async run() {
				const serverFns = await readText(path.join(rootDir, 'src/services/api/serverFns.ts'))
				const seed = await readText(path.join(rootDir, 'src/services/repository/seedRepository.ts'))
				const taskRepoPath = path.join(rootDir, 'src/services/repository/mongoTaskRepository.server.ts')
				const legacyRepoPath = path.join(rootDir, 'src/services/repository/mongoRepository.server.ts')
				let mongo: string
				try {
					mongo = await readText(taskRepoPath)
				} catch {
					mongo = await readText(legacyRepoPath)
				}
				const repoSchema = await readText(path.join(rootDir, 'src/services/schemas/repository.ts'))
				const toolsSchema = await readText(path.join(rootDir, 'src/services/schemas/schemas.ts'))
				const mapper = await readText(path.join(rootDir, 'src/services/schemas/taskMappers.ts'))

				if (!/createWriteTrace|updateWriteTrace/.test(serverFns)) {
					return fail('serverFns.ts must build TraceabilityContext via createWriteTrace / updateWriteTrace')
				}
				if (/createTask\([^,]+,\s*context\.user\.email\)/.test(serverFns)) {
					return fail('serverFns.ts must not pass a bare email as the createTask trace argument')
				}
				if (!/lastModifiedBy/.test(repoSchema) || !/lastModifiedBy/.test(toolsSchema)) {
					return fail('repository and tools Task schemas must include lastModifiedBy')
				}
				if (!/lastModifiedBy:\s*row\.lastModifiedBy/.test(mapper)) {
					return fail('toToolTask must map lastModifiedBy')
				}
				if (/_trace\??:\s*TraceabilityContext/.test(seed) || /_trace\??:\s*TraceabilityContext/.test(mongo)) {
					return fail('repository updateTask must use (not ignore) TraceabilityContext')
				}
				if (!/trace\?\.lastModifiedBy/.test(seed)) {
					return fail('seedRepository must persist lastModifiedBy from TraceabilityContext')
				}
				if (!/trace\?\.lastModifiedBy/.test(mongo)) {
					return fail('mongoRepository must persist lastModifiedBy from TraceabilityContext')
				}
				return pass()
			},
		},
		{
			id: 'architecture-verified-auth-identity',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'Bearer identity is signature-verified before the access ticket is built',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const skillMd = await readText(
					path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
				)
				const core = skillMd.split('## Core Contract')[1]?.split('## Architecture Checklist')[0] ?? ''
				if (!/signature-verified/.test(core)) {
					return fail('Core Contract must require signature verification of bearer identity')
				}
				const authPath = path.join(rootDir, 'src/middleware/auth.ts')
				let auth: string
				try {
					auth = await readText(authPath)
				} catch {
					return pass()
				}
				if (/extractIdentityFromJwt\(/.test(auth)) {
					return fail('auth middleware must not build identity from decode-only extractIdentityFromJwt', [
						'src/middleware/auth.ts',
					])
				}
				if (!/verifyAccessToken\(/.test(auth)) {
					return fail('auth middleware must verify access tokens before buildAccessTicket', ['src/middleware/auth.ts'])
				}
				if (!/resolveRequestAccess\(/.test(auth)) {
					return fail('auth middleware must resolve principals via resolveRequestAccess', ['src/middleware/auth.ts'])
				}
				const resolvePath = path.join(rootDir, 'src/services/auth/resolveRequestAccess.ts')
				try {
					const resolve = await readText(resolvePath)
					if (!/policy\.mode === ['"]verified['"]/.test(resolve)) {
						return fail('resolveRequestAccess must suppress the demo cookie in verified mode', [
							'src/services/auth/resolveRequestAccess.ts',
						])
					}
				} catch {
					return fail('Missing src/services/auth/resolveRequestAccess.ts')
				}
				return pass()
			},
		},
		{
			id: 'handbook-ai-gating-status',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'AGENTS.md does not claim chat UI always renders (Phase 3 is done)',
			async run() {
				const agents = await readText(path.join(rootDir, 'AGENTS.md'))
				if (/currently always render/.test(agents)) {
					return fail('AGENTS.md still claims chat UI always renders; Phase 3 gating is done')
				}
				return pass()
			},
		},
		{
			id: 'architecture-bounded-agent-loop',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'chat() sets agentLoopStrategy: maxIterations(N)',
			async run() {
				const chat = await readText(path.join(rootDir, 'src/routes/api/chat.ts'))
				if (!/agentLoopStrategy:\s*maxIterations\(/.test(chat)) {
					return fail('src/routes/api/chat.ts must set agentLoopStrategy: maxIterations(N)')
				}
				return pass()
			},
		},
		{
			id: 'architecture-optional-mcp-and-latest-tanstack',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'Skill documents optional MCP opt-in + latest @tanstack/*; example uses createMCPServer without MCP UI for task views',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const templateSkill = await readText(
					path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
				)
				const special = templateSkill.split('## Special Patterns')[1] ?? ''
				const fixed = templateSkill.split('## Fixed vs swappable stack')[1]?.split('## ')[0] ?? ''
				const missing = []
				if (!/Optional MCP server \(opt-in\)/.test(special) || !/createMCPServer/.test(special)) {
					missing.push('Special Patterns must document optional createMCPServer MCP opt-in')
				}
				if (!/Core Contract #11/.test(special) || !/optional/i.test(special)) {
					missing.push('MCP must be marked optional / not Core Contract #11')
				}
				if (!/Always prefer latest/.test(fixed) || !/@tanstack\/\*/.test(fixed)) {
					missing.push('Fixed vs swappable stack must require checking latest @tanstack/* versions')
				}
				const mcpServerPath = path.join(rootDir, 'src/services/ai/mcpServer.server.ts')
				const mcpRoutePath = path.join(rootDir, 'src/routes/api/mcp.ts')
				let mcpServer: string
				let mcpRoute: string
				try {
					mcpServer = await readText(mcpServerPath)
					mcpRoute = await readText(mcpRoutePath)
				} catch {
					return fail('Optional MCP reference example is missing', [
						'src/services/ai/mcpServer.server.ts',
						'src/routes/api/mcp.ts',
					])
				}
				if (!/createMCPServer/.test(mcpServer) || !/mcpDataTools|getTasksTool/.test(mcpServer)) {
					missing.push('mcpServer.server.ts must createMCPServer with shared data tools')
				}
				const mcpImports = mcpServer.match(/from ['"]@\/services\/ai\/tools['"][\s\S]*?\}/m)?.[0] ?? ''
				const mcpToolsBlock =
					mcpServer.match(/tools:\s*mcpDataTools|export const mcpDataTools = \[[\s\S]*?\]/)?.[0] ?? ''
				if (
					/showTasksViewTool|showTaskViewTool|navigateToolDef|invalidateRouterToolDef/.test(mcpImports) ||
					/showTasksViewTool|showTaskViewTool|navigateToolDef|invalidateRouterToolDef/.test(mcpToolsBlock)
				) {
					missing.push('MCP server must not expose client tools or A2UI show*View tools')
				}
				if (!/handleMcp/.test(mcpRoute) || !/createFileRoute\('\/api\/mcp'\)/.test(mcpRoute)) {
					missing.push('src/routes/api/mcp.ts must mount handleMcp at /api/mcp')
				}
				if (/ui\.resourceUri|resourceUri/.test(mcpServer)) {
					missing.push('MCP server must not wire MCP Apps ui.resourceUri for task views')
				}
				return missing.length === 0 ? pass() : fail('Optional MCP / latest TanStack contract drifted', missing)
			},
		},
		{
			id: 'architecture-import-protection',
			skill: 'tanstack-promptable-fullstack-app-template',
			description: 'vite.config.ts configures tanstackStart importProtection',
			async run() {
				const viteConfig = await readText(path.join(rootDir, 'vite.config.ts'))
				if (!/importProtection/.test(viteConfig) || !/behavior:\s*['"]error['"]/.test(viteConfig)) {
					return fail('vite.config.ts must enable tanstackStart importProtection with behavior error')
				}
				return pass()
			},
		},
		{
			id: 'template-skill-vendor-agnostic',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'Architecture skill stays vendor-agnostic (no concrete LLM provider pins) and documents Fixed vs swappable stack at the TanStack AI adapter boundary',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const templateSkill = await readText(
					path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
				)
				const violations = []
				for (const pattern of [...ARCHITECTURE_VENDOR_FORBIDDEN, ...ARCHITECTURE_SKILL_LLM_PROVIDER_PINS]) {
					if (pattern.test(templateSkill)) {
						violations.push(`SKILL.md matches ${pattern}`)
					}
				}
				if (!/## Fixed vs swappable stack/.test(templateSkill)) {
					violations.push('SKILL.md missing "Fixed vs swappable stack" section')
				}
				const fixed = templateSkill.split('## Fixed vs swappable stack')[1]?.split('## ')[0] ?? ''
				if (!/AIAdapterService/.test(fixed)) {
					violations.push('Fixed vs swappable stack must mention AIAdapterService')
				}
				if (!/@tanstack\/ai-\*/.test(fixed)) {
					violations.push('Fixed vs swappable stack must mention @tanstack/ai-* adapter packages')
				}
				if (
					!/\*\*Local sources only:\*\*/.test(templateSkill) ||
					!/mutable remote raw source URLs/.test(templateSkill)
				) {
					violations.push('SKILL.md missing Local sources only guard (W012)')
				}
				if (/raw\.githubusercontent\.com/.test(templateSkill)) {
					violations.push('SKILL.md must not contain raw.githubusercontent.com links (W012)')
				}
				return violations.length === 0
					? pass()
					: fail('Architecture skill must stay vendor-agnostic and document swappable stack', violations)
			},
		},
		{
			id: 'promptable-ux-concepts',
			skill: 'promptable-ux',
			description:
				'Shared UX skill defines both prompt concepts; mobile first stays out of the architecture core contract',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				let skillMd: string
				try {
					skillMd = await readText(path.join(agentSkillsDir, 'promptable-ux', 'SKILL.md'))
				} catch {
					return fail('Missing .agents/skills/promptable-ux/SKILL.md')
				}
				const agents = await readText(path.join(rootDir, 'AGENTS.md'))
				const templateSkill = await readText(
					path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
				)
				const layout = await readText(path.join(rootDir, 'src/components/AppLayout/AppLayout.tsx'))
				const shared = skillMd.split('## Shared UX')[1]?.split('## Promptable UI (side)')[0] ?? ''
				if (!/## Promptable UI \(side\)/.test(skillMd) || !/## Prompt-first/.test(skillMd)) {
					return fail('promptable-ux must define Promptable UI (side) and Prompt-first')
				}
				if (!/Mobile first \(default\)/.test(shared)) {
					return fail('Shared UX must include mobile first as the default')
				}
				if (!/Ask the developer/.test(skillMd)) {
					return fail('promptable-ux must ask the developer before an undeclared concept or leaving mobile first')
				}
				if (!/developer\.mozilla\.org\/en-US\/docs\/Glossary\/Mobile_First/.test(shared)) {
					return fail('Mobile first must cite the MDN glossary definition')
				}
				if (!/Promptable UI \(side\)/.test(layout)) {
					return fail('AppLayout must declare Promptable UI (side)')
				}
				const specialMatch = templateSkill.split('## Special Patterns')[1] ?? ''
				const coreMatch = templateSkill.split('## Core Contract')[1]?.split('## Architecture Checklist')[0] ?? ''
				if (
					/Mobile first \(default\)/.test(specialMatch) ||
					/developer\.mozilla\.org\/en-US\/docs\/Glossary\/Mobile_First/.test(specialMatch)
				) {
					return fail('Architecture skill must point at promptable-ux instead of owning the mobile-first essay')
				}
				if (/AppShell/.test(specialMatch) || /burger/i.test(specialMatch)) {
					return fail('Architecture skill must not prescribe chrome widgets')
				}
				if (/mobile first/i.test(coreMatch) || /mobile-first/i.test(coreMatch)) {
					return fail('Mobile first must not be listed in Core Contract')
				}
				if (!/\*\*`promptable-ux`\*\*\s*\(companion\)/.test(templateSkill)) {
					return fail('Parent architecture skill must list promptable-ux as a companion')
				}
				if (!/Mobile first \(default\)/.test(agents) || !/Ask the developer/.test(agents)) {
					return fail('AGENTS.md must document mobile first as default and ask the developer')
				}
				if (!/Promptable UI \(side\)/.test(agents) || !/Prompt-first/.test(agents)) {
					return fail('AGENTS.md must name both prompt concepts')
				}
				return pass()
			},
		},
		{
			id: 'reference-tech-stack-map',
			skill: 'reference-tech-stack',
			description: 'Reference stack skill publishes a Stack map section',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const skillMdPath = path.join(agentSkillsDir, 'reference-tech-stack', 'SKILL.md')
				try {
					await fs.access(skillMdPath)
				} catch {
					return fail('Missing .agents/skills/reference-tech-stack/SKILL.md')
				}
				const skillMd = await readText(skillMdPath)
				if (!/## Stack map/.test(skillMd)) {
					return fail('reference-tech-stack SKILL.md must include a Stack map section')
				}
				if (!/Optional MCP|createMCPServer|@tanstack\/ai-mcp/.test(skillMd)) {
					return fail('reference-tech-stack Stack map must mention optional MCP / @tanstack/ai-mcp')
				}
				if (!/TanStack packages stay current|latest/.test(skillMd)) {
					return fail('reference-tech-stack must tell agents to keep @tanstack/* current')
				}
				const stackMap = skillMd.split('## Stack map')[1]?.split('## ')[0] ?? ''
				const aiAdapterRow =
					stackMap
						.split('\n')
						.find((line) => /^\|\s*AI adapter\s*\|/i.test(line))
						?.trim() ?? ''
				if (!aiAdapterRow) {
					return fail('reference-tech-stack Stack map must include an AI adapter row')
				}
				if (!/AIAdapterService/.test(aiAdapterRow)) {
					return fail('reference-tech-stack AI adapter row must mention AIAdapterService')
				}
				if (!/@tanstack\/ai-\*/.test(aiAdapterRow)) {
					return fail('reference-tech-stack AI adapter row must mention @tanstack/ai-* adapters')
				}
				if (!/this (repository|repo|template)/i.test(aiAdapterRow)) {
					return fail(
						'reference-tech-stack AI adapter row must label the listed order as this repository/repo/template default',
					)
				}
				const uiKitRow =
					stackMap
						.split('\n')
						.find((line) => /^\|\s*UI kit\s*\|/i.test(line))
						?.trim() ?? ''
				if (!uiKitRow) {
					return fail('reference-tech-stack Stack map must include a UI kit row')
				}
				if (!/Kit over native HTML|native HTML/i.test(skillMd)) {
					return fail('reference-tech-stack must mark a clear preference for kit components over native HTML')
				}
				if (!/Anchor|<a href/i.test(skillMd)) {
					return fail('reference-tech-stack must exemplify kit Anchor (or equivalent) over bare <a href>')
				}
				return pass()
			},
		},
		{
			id: 'handbook-kit-over-native-html',
			skill: 'reference-tech-stack',
			description: 'AGENTS.md §3 prefers kit components over bare HTML elements',
			async run() {
				const agentsMd = await readText(path.join(rootDir, 'AGENTS.md'))
				const stylingSection = agentsMd.split(/## 3\. Styling and UI Components/)[1]?.split(/^## /m)[0] ?? ''
				if (!stylingSection) {
					return fail('AGENTS.md missing §3 Styling and UI Components')
				}
				if (!/raw HTML|native HTML|bare HTML|<a href/i.test(stylingSection)) {
					return fail('AGENTS.md §3 must prefer kit components over raw/native HTML (e.g. Anchor vs <a href>)')
				}
				if (!/Anchor/i.test(stylingSection)) {
					return fail('AGENTS.md §3 must name Anchor (or equivalent kit link) as the preferred link component')
				}
				return pass()
			},
		},
		{
			id: 'repository-architecture-skill-contract',
			skill: 'repository-architecture',
			description: 'Repository architecture skill documents ownership, resource lifetime, and Java/Python equivalents',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const skillMdPath = path.join(agentSkillsDir, 'repository-architecture', 'SKILL.md')
				let skillMd: string
				try {
					skillMd = await readText(skillMdPath)
				} catch {
					return pass()
				}
				const required = [
					['## Boundary and ownership', 'Boundary and ownership section'],
					['## Boundary validation', 'Boundary validation section'],
					['runtime validator', 'Runtime validators for erased or dynamic types'],
					['Pydantic', 'Python Pydantic example'],
					['strongly typed', 'Strongly typed languages decode into the domain type'],
					['## Resource lifetime is not data cleanup', 'Resource lifetime section'],
					['Symbol.asyncDispose', 'TypeScript AsyncDisposable ownership'],
					['AutoCloseable', 'Java AutoCloseable equivalent'],
					['__aexit__', 'Python async context-manager magic method'],
					['Never perform stale-data deletion in a disposer', 'Disposer must not sweep stale data'],
					['## Migration and verification workflow', 'Migration workflow'],
				]
				const missing = required.filter(([needle]) => !skillMd.includes(needle)).map(([, label]) => label)
				if (missing.length > 0) {
					return fail('repository-architecture skill is missing required contract text', missing)
				}

				const parentPath = path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md')
				try {
					const parent = await readText(parentPath)
					if (!/\*\*`repository-architecture`\*\*\s*\(companion\)/.test(parent)) {
						return fail('Parent architecture skill must list repository-architecture as a companion')
					}
				} catch {
					// Partial fixtures may omit the parent skill.
				}
				return pass()
			},
		},
		{
			id: 'repository-driver-confined',
			skill: 'repository-architecture',
			description: 'Database driver imports stay in the composition root and repository implementations',
			async run() {
				let srcFiles: string[]
				try {
					srcFiles = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx', '.mts'] })
				} catch {
					return pass()
				}
				const driverImport = /from\s+['"]mongodb['"]|new MongoClient\b|\.collection\s*(?:<[^>]+>)?\(/
				const violations = []
				for (const filePath of srcFiles) {
					const rel = relative(rootDir, filePath)
					if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue
					if (rel.startsWith('src/services/db/')) continue
					if (rel.startsWith('src/services/repository/') && rel.endsWith('.server.ts')) continue
					const content = await readText(filePath)
					if (driverImport.test(content)) {
						violations.push(rel)
					}
				}
				return violations.length === 0
					? pass()
					: fail('Database driver access must stay in src/services/db and src/services/repository', violations)
			},
		},
		{
			id: 'repository-collection-owners',
			skill: 'repository-architecture',
			description: 'Mongo collection owners bind collections, declare indexes, and the scope only closes the client',
			async run() {
				const taskPath = path.join(rootDir, 'src/services/repository/mongoTaskRepository.server.ts')
				const userPath = path.join(rootDir, 'src/services/repository/mongoUserRepository.server.ts')
				const facadePath = path.join(rootDir, 'src/services/repository/mongoRepository.server.ts')
				try {
					await fs.access(facadePath)
				} catch {
					return pass()
				}
				const hasTask = await fs
					.access(taskPath)
					.then(() => true)
					.catch(() => false)
				const hasUser = await fs
					.access(userPath)
					.then(() => true)
					.catch(() => false)
				if (!hasTask || !hasUser) {
					const missing = []
					if (!hasTask) missing.push('mongoTaskRepository.server.ts')
					if (!hasUser) missing.push('mongoUserRepository.server.ts')
					return fail('Mongo facade requires task and user collection owner modules', missing)
				}
				const task = await readText(taskPath)
				const user = await readText(userPath)
				const facade = await readText(facadePath)
				const scope = await readText(path.join(rootDir, 'src/services/db/mongoClient.server.ts'))
				const missing = []
				if (!/private readonly collection/.test(task))
					missing.push('task collection is not a private constructor field')
				if (!/private readonly collection/.test(user))
					missing.push('user collection is not a private constructor field')
				if (!/createIndex\(\{ id: 1 \}/.test(task)) missing.push('task owner must declare the id index')
				if (!/createIndex\(\{ email: 1 \}/.test(user)) missing.push('user owner must declare the email index')
				if (!/this\.tasks\.createIndexes\(/.test(facade) || !/this\.users\.createIndexes\(/.test(facade)) {
					missing.push('facade must delegate createIndexes to collection owners')
				}
				if (!/Symbol\.asyncDispose/.test(scope)) missing.push('scope must dispose the client')
				if (/deleteMany|cleanupStale/.test(scope)) missing.push('scope dispose must not sweep persisted rows')
				if (missing.length > 0) {
					return fail('Mongo repositories must follow collection ownership and resource lifetime', missing)
				}

				const srcFiles = await walkFiles(path.join(rootDir, 'src'), { extensions: ['.ts', '.tsx'] })
				const clientOwners = []
				for (const filePath of srcFiles) {
					const rel = relative(rootDir, filePath)
					if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue
					const content = await readText(filePath)
					if (/new MongoClient\b/.test(content) && rel !== 'src/services/db/mongoClient.server.ts') {
						clientOwners.push(rel)
					}
				}
				return clientOwners.length === 0
					? pass()
					: fail('new MongoClient is owned by src/services/db/mongoClient.server.ts', clientOwners)
			},
		},
		{
			id: 'choose-ux-asks-when-unclear',
			skill: 'tanstack-promptable-fullstack-app-template',
			description:
				'When the user experience is not clear, the architecture skill and both UX companions ask which of side, prompt-first, or agentic to implement and wait',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				const readSkill = async (id: string) => readText(path.join(agentSkillsDir, id, 'SKILL.md'))
				let architecture: string
				let promptable: string
				let agentic: string
				try {
					architecture = await readSkill('tanstack-promptable-fullstack-app-template')
					promptable = await readSkill('promptable-ux')
					agentic = await readSkill('agentic-ux')
				} catch {
					return fail('Choose a UX eval requires the architecture, promptable-ux, and agentic-ux skills')
				}
				const violations = uxChoiceViolations({ architecture, promptable, agentic })
				return violations.length === 0
					? pass()
					: fail('UX skills must ask which experience to implement when it is not clear', violations)
			},
		},
		{
			id: 'agentic-ux-shell-contract',
			skill: 'agentic-ux',
			description:
				'Agentic skill recipe matches the example shell: declarative A2UI Surface, no route chrome, no iframe',
			async run() {
				const { agentSkillsDir } = getSkillPaths(rootDir)
				let skillMd: string
				try {
					skillMd = await readText(path.join(agentSkillsDir, 'agentic-ux', 'SKILL.md'))
				} catch {
					return fail('Missing .agents/skills/agentic-ux/SKILL.md')
				}
				const missing = []
				if (!/## Shell/.test(skillMd)) missing.push('Shell section')
				if (!/## View strategy/.test(skillMd)) missing.push('View strategy section')
				if (!/@a2ui-bridge\/react/.test(skillMd) || !/createComponentMapping/.test(skillMd)) {
					missing.push('Mantine A2UI catalog recipe')
				}
				if (!/Unknown component types render nothing/.test(skillMd)) missing.push('unknown component rule')
				if (!/varied catalog/i.test(skillMd) || !/chosen UI kit already provides/.test(skillMd)) {
					missing.push('components-first catalog rule')
				}
				if (!/"chart"/.test(skillMd) || !/kit chart widgets/.test(skillMd)) {
					missing.push('chart presentation rule')
				}
				if (!/## Security/.test(skillMd)) missing.push('Security section')
				if (
					!/## Untrusted content/.test(skillMd) ||
					!/data to display or summarize/.test(skillMd) ||
					!/indirect prompt injection/.test(skillMd)
				) {
					missing.push('Untrusted content guard (W011)')
				}
				if (!/No `ChatDrawer`, `PromptBar`, `AppNavbar`/.test(skillMd)) missing.push('no route-component reuse rule')
				if (!/docs\/help\.md/.test(skillMd) || !/sentence case/.test(skillMd)) {
					missing.push('hero and tool-status rules')
				}
				if (!/provider payload/.test(skillMd)) missing.push('short error alert rule')
				if (!/one short sentence/.test(skillMd) || !/demo visitor/.test(skillMd)) {
					missing.push('answer and demo-assignee rules')
				}
				if (!/without waiting|without sending another model turn|without another model turn/.test(skillMd)) {
					missing.push('direct detail-open rule')
				}
				if (!/bare colon/.test(skillMd)) missing.push('empty markdown-link label rule')
				if (!/No raw ids/.test(skillMd)) missing.push('card presentation rule')
				if (!/\*\*`agentic-ux`\*\*\s*\(companion\)/.test(skillMd) && !/agentic-ux/.test(skillMd)) {
					missing.push('companion wiring')
				}
				if (missing.length > 0) {
					return fail('agentic-ux skill is missing required contract text', missing)
				}
				const templateSkill = await readText(
					path.join(agentSkillsDir, 'tanstack-promptable-fullstack-app-template', 'SKILL.md'),
				)
				if (!/\*\*`agentic-ux`\*\*\s*\(companion\)/.test(templateSkill)) {
					return fail('Parent architecture skill must list agentic-ux as a companion')
				}
				const tools = await readText(path.join(rootDir, 'src/services/ai/tools.ts'))
				const taskViews = await readText(path.join(rootDir, 'src/services/ai/taskViews.server.ts'))
				const messages = await readText(path.join(rootDir, 'src/services/a2ui/taskViewMessages.ts'))
				const catalog = await readText(path.join(rootDir, 'src/services/a2ui/mantineCatalog.tsx'))
				const chatRoute = await readText(path.join(rootDir, 'src/routes/api/chat.ts'))
				const toolSource = await readChatToolSource(rootDir, chatRoute)
				const surface = await readText(path.join(rootDir, 'src/components/AgenticA2ui/AgenticA2uiSurface.tsx'))
				const shell = await readText(path.join(rootDir, 'src/components/AgenticShell/AgenticShell.tsx'))
				const thread = await readText(path.join(rootDir, 'src/components/AgenticShell/AgenticThread.tsx'))
				const composer = await readText(path.join(rootDir, 'src/components/AgenticShell/AgenticComposer.tsx'))
				const labels = await readText(path.join(rootDir, 'src/components/PromptChat/toolLabels.ts'))
				const drift = []
				if (/resourceUri/.test(taskViews)) {
					drift.push('task view tools return data only and must not link an HTML resource')
				}
				if (!/showTasksViewTool/.test(toolSource) || !/showTaskViewTool/.test(toolSource)) {
					drift.push('agentic chat must register the task view tools')
				}
				if (/connectTaskViewsMcp|mcp:\s*\{\s*clients:/.test(chatRoute)) {
					drift.push('task views must not be served as MCP UI documents')
				}
				if (/readResource:/.test(taskViews) || /readResource:/.test(tools)) {
					drift.push('view tools must not bind readResource themselves')
				}
				if (!/Surface/.test(surface) || !/mantineTaskCatalog/.test(surface) || !/acceptA2uiMessages/.test(surface)) {
					drift.push('AgenticA2uiSurface must render Surface through the Mantine catalog after acceptA2uiMessages')
				}
				if (!/buildTaskViewMessages/.test(messages) || !/open-task/.test(messages)) {
					drift.push('task view messages must be built from tool data with an open-task action')
				}
				if (
					!/presentation === 'chart'/.test(taskViews) ||
					!/StatCard/.test(messages) ||
					!/DistributionBar/.test(messages) ||
					!/DonutChart/.test(messages) ||
					!/BarChart/.test(messages)
				) {
					drift.push(
						'showTasksView chart presentation must build StatCard, DistributionBar, DonutChart, and BarChart nodes',
					)
				}
				if (/dangerouslySetInnerHTML/.test(catalog) || !/UnknownA2uiNode/.test(catalog)) {
					drift.push('the Mantine catalog must drop unknown components and must not inject HTML')
				}
				if (
					!/BarChartAdapter/.test(catalog) ||
					!/DonutChartAdapter/.test(catalog) ||
					!/StatCardAdapter/.test(catalog) ||
					!/DistributionBarAdapter/.test(catalog) ||
					!/MermaidAdapter/.test(catalog)
				) {
					drift.push('the Mantine catalog must register chart primitives, Mermaid, and custom visual components')
				}
				if (!/presentation === 'flowchart'/.test(messages) || !/presentation === 'gantt'/.test(messages)) {
					drift.push('task view messages must build flowchart and gantt Mermaid presentations')
				}
				if (/emitMcpUiResource|showTasksViewTool/.test(tools)) {
					drift.push('tools.ts must not register the view tools')
				}
				if (/ChatDrawer|PromptBar|AppNavbar/.test(shell)) {
					drift.push('AgenticShell must not mount route-based prompt chrome')
				}
				if (!/withoutDemoAssignee/.test(taskViews) || !/isDemoTestEmail/.test(taskViews)) {
					drift.push('showTasksView must drop a demo visitor email before querying')
				}
				if (!/one short sentence/.test(chatRoute) || !/Never pass this email as an assignee filter/.test(chatRoute)) {
					drift.push('agentic system prompt must keep answers short and must not filter my tasks by the demo email')
				}
				if (
					!/Never call \*\*navigate\*\* or \*\*invalidateRouter\*\*[\s\S]*?call \*\*showTasksView\*\* or \*\*showTaskView\*\* again/.test(
						chatRoute,
					)
				) {
					drift.push('agentic layout must re-call showTasksView/showTaskView after writes')
				}
				if (
					!/always call \*\*invalidateRouter\*\*[\s\S]*?call \*\*showTasksView\*\* or \*\*showTaskView\*\* again/.test(
						chatRoute,
					)
				) {
					drift.push(
						'route extensions must invalidateRouter and re-call showTasksView/showTaskView after writes so inline A2UI stays fresh',
					)
				}
				if (!/friendlyChatError/.test(composer)) {
					drift.push('the composer must show a short alert, not the provider payload')
				}
				if (!/Show my tasks/.test(thread) || /Summarize my task overview/.test(thread)) {
					drift.push('the empty hero must use view starters, not route help bullets')
				}
				if (!/Open the detail view for/.test(thread) || !/getTask\(/.test(thread)) {
					drift.push('a card that names a task id must open that detail view without another model turn')
				}
				if (!/findRememberedTask/.test(thread)) {
					drift.push('opening a task must use the task already returned in the thread')
				}
				if (!/rememberSeedTasks/.test(chatRoute)) {
					drift.push('chat must replay seed tasks from earlier tool results before the next read')
				}
				if (!/showing tasks/.test(labels)) {
					drift.push('tool status labels must be sentence case')
				}
				if (!/buildTaskViewMessages/.test(thread) || !/promptFromA2uiAction/.test(thread)) {
					drift.push('the thread must render task data through the A2UI surface')
				}
				if (/AgenticMcpRenderer|sandbox_proxy/.test(thread)) {
					drift.push('the thread must not render iframe MCP UI documents')
				}
				if (drift.length > 0) {
					return fail('Agentic example drifted from the agentic-ux recipe', drift)
				}
				return pass()
			},
		},
		{
			id: 'agentic-browser-context-surface',
			skill: 'agentic-ux',
			description: 'Agentic browserContext includes a surface marker and omits location fields',
			async run() {
				const schema = await readText(path.join(rootDir, 'src/services/schemas/schemas.ts'))
				const capture = await readText(path.join(rootDir, 'src/utils/browserContext.ts'))
				if (!/surface:\s*z[\s\S]*literal\('agentic'\)/.test(schema) && !/surface:[\s\S]*'agentic'/.test(schema)) {
					return fail('BrowserContextSchema must allow an agentic surface marker')
				}
				if (!/surface:\s*'agentic'/.test(capture) || !/captureAgenticBrowserContext/.test(capture)) {
					return fail('captureAgenticBrowserContext must set surface: "agentic"')
				}
				if (/function captureAgenticBrowserContext[\s\S]*currentPathname/.test(capture)) {
					return fail('captureAgenticBrowserContext must omit location fields')
				}
				return pass()
			},
		},
		{
			id: 'agentic-domain-route-redirect',
			skill: 'agentic-ux',
			description: 'Root beforeLoad redirects domain routes to / when promptConcept is agentic',
			async run() {
				const root = await readText(path.join(rootDir, 'src/routes/__root.tsx'))
				if (
					!/beforeLoad:/.test(root) ||
					!/promptConcept === 'agentic'/.test(root) ||
					!/redirect\(\{\s*to:\s*'\/'[\s,}]/.test(root)
				) {
					return fail('__root.tsx must redirect non-/ user routes to / when promptConcept is agentic')
				}
				return pass()
			},
		},
	]
}
