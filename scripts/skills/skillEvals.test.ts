import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
	createSkillEvals,
	type SkillEvalResult,
	sentryPrivacyCollectionViolations,
	uxChoiceViolations,
} from './skillEvals'
import { COMPANION_NO_AUTO_INSTALL } from './validateSkills.mjs'

const createdDirs: string[] = []

const PUBLISHED_SKILLS = [
	'observability-and-env',
	'tanstack-promptable-fullstack-app-template',
	'promptable-ux',
	'reference-tech-stack',
	'repository-architecture',
	'agentic-ux',
] as const

const FIXTURE_SKILLS = [
	{
		id: 'tanstack-promptable-fullstack-app-template',
		companionSkills: [
			{ id: 'observability-and-env', relationship: 'companion', summary: 'Env and logging companion.' },
			{ id: 'reference-tech-stack', relationship: 'companion', summary: 'Opinionated package map.' },
		],
	},
	{
		id: 'observability-and-env',
		companionSkills: [
			{
				id: 'tanstack-promptable-fullstack-app-template',
				relationship: 'parent',
				summary: 'Architecture parent skill.',
			},
			{ id: 'reference-tech-stack', relationship: 'companion', summary: 'Opinionated package map.' },
		],
	},
	{
		id: 'reference-tech-stack',
		companionSkills: [
			{
				id: 'tanstack-promptable-fullstack-app-template',
				relationship: 'parent',
				summary: 'Architecture parent skill.',
			},
			{ id: 'observability-and-env', relationship: 'companion', summary: 'Env and logging companion.' },
		],
	},
] as const

function fixtureSkillMd(skill: (typeof FIXTURE_SKILLS)[number], extraSections = '') {
	const companions = skill.companionSkills
		.map((companion) => `- **\`${companion.id}\`** (${companion.relationship}) — ${companion.summary}`)
		.join('\n')

	return `---
name: ${skill.id}
description: "**WORKFLOW SKILL** - Fixture for ${skill.id}. USE FOR: ${skill.id} tasks. DO NOT USE FOR: unrelated work. INVOKES: companion skills. FOR SINGLE OPERATIONS: Load the matching companion instead."
license: MIT
---

## Companion skills

Prefer the Agent Plugin. ${COMPANION_NO_AUTO_INSTALL} — installs are a human/operator step. If a listed companion is missing, stop and tell the operator.

${companions}

## Skill routing

${extraSections}`
}

async function createMinimalWorkspace(overrides: Record<string, string> = {}) {
	const rootDir = await mkdtemp(path.join(os.tmpdir(), 'skill-eval-'))
	createdDirs.push(rootDir)

	const skillFiles = Object.fromEntries(
		FIXTURE_SKILLS.map((skill) => {
			const extra =
				skill.id === 'tanstack-promptable-fullstack-app-template'
					? '## Fixed vs swappable stack\n## URL-Recoverable State & Prop-Driven Components\nOverusing useState and useEffect is a code smell.\n### Tri-modal UX architecture (4 seams, 1 shared core)\n### Per-entity 3-UX checklist\n'
					: skill.id === 'reference-tech-stack'
						? '## Stack map\n'
						: ''
			return [`.agents/skills/${skill.id}/SKILL.md`, fixtureSkillMd(skill, extra)]
		}),
	)

	const files: Record<string, string> = {
		'src/env/webEnv.server.ts': 'export const webServerEnv = {}\nexport const shellSession = {}\n',
		'src/utils/logger.ts': 'export function createModuleLogger() {}\n',
		'src/utils/serverLogger.ts': 'export const createServerLogger = () => {}\n',
		'src/start.ts':
			"import { webEnvMiddleware } from './middleware/webEnv'\nexport const startInstance = { requestMiddleware: [webEnvMiddleware] }\n",
		'src/routes/__root.tsx': 'export const loader = () => getBrowserShellSession()\n',
		'src/components/AppLayout/AppLayout.tsx':
			'shellSession.promptConcept\n{aiAvailable ? <><AgenticChatProvider /><AgenticShell /><PromptChatProvider><ChatDrawer /><PromptBar /></PromptChatProvider></> : null}\n',
		'src/services/api/serverFns.ts':
			'export const x = () => toToolTask(); export const y = () => toToolUserProfile()\nconst trace = createWriteTrace(context.user.email)\nconst updateTrace = updateWriteTrace(context.user.email)\n',
		'src/services/repository/mongoRepository.server.ts':
			'import { parseTaskRepoList, parseDistinctValues, parseUserProfileRepoOrNull } from "../schemas/repoParsers"\nexport class MongoRepository { async getTasks() { return parseTaskRepoList(rows) } async getDistinctValues() { return parseDistinctValues(values) } async updateTask(_id, _input, trace) { return { lastModifiedBy: trace?.lastModifiedBy } } }\n',
		'src/services/repository/seedRepository.ts':
			'export class SeedRepository { async updateTask(_id, _input, trace) { return { lastModifiedBy: trace?.lastModifiedBy } } }\n',
		'src/services/schemas/repository.ts': 'export const TaskRepoSchema = { lastModifiedBy: true }\n',
		'src/services/schemas/schemas.ts': 'export const TaskSchema = { lastModifiedBy: true }\n',
		'src/services/schemas/shellSession.ts':
			"export const PromptConceptSchema = z.enum(['side', 'prompt-first', 'agentic'])\nexport const ShellSessionSchema = z.object({ promptConcept: PromptConceptSchema })\n",
		'src/services/schemas/taskMappers.ts':
			'export const toToolTask = (row) => ({ lastModifiedBy: row.lastModifiedBy })\n',
		'src/routes/index.tsx':
			"const homeScreens = { side: SideHome, 'prompt-first': PromptFirstHome, agentic: AgenticHome } satisfies Record<PromptConcept, unknown>\n",
		'src/components/PromptChat/ChatThread.tsx':
			'export function ChatThread() { return <AgenticMessageItems messages={[]} opened={[]} today="" onPrompt={() => {}} /> }\n',
		'src/components/PromptChat/PromptChatContext.tsx':
			'export function PromptChatProvider() { const { opened, handlePrompt } = useInlineDetailViews(messages, sendMessage, today); return null }\n',
		'AGENTS.md': '## Skill alignment roadmap\nPhase 3 chat gating is done.\n',
		'src/routes/api/chat.ts':
			'promptConcept\nPROMPT_FIRST_LAYOUT\nSIDE_LAYOUT\nAGENTIC_SYSTEM_PROMPT\nshowTasksViewTool\nnavigateToolDef\nchat({ agentLoopStrategy: maxIterations(10) })\n',
		'vite.config.ts': "tanstackStart({ importProtection: { behavior: 'error' } })\n",
		...skillFiles,
		'instrument.env.shared.mts': 'export const DeploymentEnvSchema = {}\n',
		'instrument.env.mts': 'export function resolveSentryBootstrapEnv() {}\n',
		'instrument.shared.mts': 'export function initSentry() {}\n',
		'instrument.server.mts': 'import "./instrument.env.mts"\n',
		'tsconfig.instrument.json': '{}\n',
		'package.json': JSON.stringify({ scripts: { build: 'vite build && tsc -p tsconfig.instrument.json' } }),
		...overrides,
	}

	for (const [relativePath, content] of Object.entries(files)) {
		const target = path.join(rootDir, relativePath)
		await mkdir(path.dirname(target), { recursive: true })
		await writeFile(target, content, 'utf8')
	}

	return rootDir
}

async function runEval(rootDir: string, id: string): Promise<SkillEvalResult> {
	const evalDef = createSkillEvals(rootDir).find((entry) => entry.id === id)
	expect(evalDef, id).toBeDefined()
	return evalDef?.run() ?? { pass: false, message: `Missing eval ${id}` }
}

afterEach(async () => {
	await Promise.all(createdDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function formatEvalFailure(result: SkillEvalResult) {
	if (result.pass) return ''
	const files = (result.files ?? []).map((file) => `- ${file}`).join('\n')
	return [result.message, files].filter(Boolean).join('\n')
}

const workspaceEvals = createSkillEvals()
const skills = [...new Set(workspaceEvals.map((evalDef) => evalDef.skill))]

describe('skill evals', () => {
	it('covers every published skill', () => {
		expect(skills).toEqual([...PUBLISHED_SKILLS])
	})

	for (const skill of skills) {
		describe(skill, () => {
			for (const evalDef of workspaceEvals.filter((entry) => entry.skill === skill)) {
				it(`${evalDef.id}: ${evalDef.description}`, async () => {
					const result = await evalDef.run()
					expect(result.pass, formatEvalFailure(result)).toBe(true)
				})
			}
		})
	}
})

describe('skill eval fixtures', () => {
	it('fails when process.env leaks into application code', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/bad.ts': 'const x = process.env.SECRET\n',
		})
		const result = await runEval(rootDir, 'observability-process-env-centralized')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/services/bad.ts')
		}
	})

	it('fails when a client-shared module imports a src/env server module', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/Bad/Bad.tsx': "import { webServerEnv } from '../../env/webEnv.server'\n",
		})
		const result = await runEval(rootDir, 'observability-no-client-env-imports')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/components/Bad/Bad.tsx')
		}
	})

	it('allows inline type-only imports from src/env in client-shared modules', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/Ok/Ok.tsx': "import { type WebServerEnv } from '../../env/webEnv.server'\nexport const x = 1\n",
		})
		const result = await runEval(rootDir, 'observability-no-client-env-imports')
		expect(result.pass).toBe(true)
	})

	it('fails when application code imports the database driver outside repository implementations', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/api/rawDriver.ts': "import { MongoClient } from 'mongodb'\n",
		})
		const result = await runEval(rootDir, 'repository-driver-confined')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/services/api/rawDriver.ts')
		}
	})

	it('fails when repository consumer contracts import the database driver', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/repository/types.ts': "import type { Collection } from 'mongodb'\n",
		})
		const result = await runEval(rootDir, 'repository-driver-confined')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/services/repository/types.ts')
		}
	})

	it('fails when the mongo facade exists without both collection owners', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/repository/mongoRepository.server.ts': 'export class MongoRepository {}\n',
			'src/services/db/mongoClient.server.ts': 'export const scope = { [Symbol.asyncDispose]: async () => {} }\n',
		})
		const result = await runEval(rootDir, 'repository-collection-owners')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('mongoTaskRepository.server.ts')
		}
	})

	it('fails the UX eval when a skill picks prompt-first instead of asking', () => {
		const skills = {
			architecture: `## Choose a UX
| **side** | **\`promptable-ux\`** | Domain screens |
| **prompt-first** | **\`promptable-ux\`** | Composer |
| **agentic** | **\`agentic-ux\`** | Thin shell |
When the app already sets PROMPT_CONCEPT, keep that declaration.
When it is not clear which user experience to implement, ask which of the three and wait.
Do not pick one.
## Next
`,
			promptable: `When it is not clear which user experience to implement, ask which of the three and wait. Do not pick one.`,
			agentic: `When it is not clear which user experience to implement, ask which of the three and wait. Do not build this shell as a fallback.`,
		}
		expect(uxChoiceViolations(skills)).toEqual([])
		expect(
			uxChoiceViolations({
				...skills,
				architecture: skills.architecture.replace(
					'Do not pick one.',
					'If the user does not choose, use **prompt-first**.',
				),
			}).join('\n'),
		).toMatch(/chooses an experience when the choice is missing/)
		expect(
			uxChoiceViolations({
				...skills,
				architecture: `${skills.architecture}\nPrompt-first is the default when no choice is provided.`,
			}).join('\n'),
		).toMatch(/prompt-first is the default/i)
		expect(
			uxChoiceViolations({
				...skills,
				promptable: `${skills.promptable}\nWhen unclear, choose side.`,
			}).join('\n'),
		).toMatch(/choose side/)
		expect(
			uxChoiceViolations({
				...skills,
				agentic: 'Build the agentic shell.',
			}).join('\n'),
		).toMatch(/agentic-ux must ask which of the three/)
	})

	it('fails when mongo repository casts TaskRepo results', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/repository/mongoRepository.server.ts': 'return col.find() as Promise<TaskRepo[]>\n',
		})
		const result = await runEval(rootDir, 'architecture-mongo-repo-parse')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/services/repository/mongoRepository.server.ts')
		}
	})

	it('fails when a page component uses useState or useEffect instead of URL-recoverable props', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/TasksPage/TasksPage.tsx':
				"import { useState } from 'react'\nexport function TasksPage() { const [s, setS] = useState('done'); return s }\n",
		})
		const result = await runEval(rootDir, 'architecture-url-recoverable-state')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/components/TasksPage/TasksPage.tsx')
		}
	})

	it('fails when shellSession.ts omits one of the 3 UX prompt concepts', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/services/schemas/shellSession.ts':
				"export const PromptConceptSchema = z.enum(['side', 'prompt-first'])\nexport const ShellSessionSchema = z.object({ promptConcept: PromptConceptSchema })\n",
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/services/schemas/shellSession.ts')
		}
	})

	it('fails when routes/index.tsx does not exhaustively map all 3 PromptConcept values', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/routes/index.tsx': 'const homeScreens = { side: SideHome }\n',
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/routes/index.tsx')
		}
	})

	it('fails when ChatThread does not reuse AgenticMessageItems from AgenticThread', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/PromptChat/ChatThread.tsx': 'export function ChatThread() { return null }\n',
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/components/PromptChat/ChatThread.tsx')
		}
	})

	it('fails when AppLayout omits shellSession.promptConcept selection', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/AppLayout/AppLayout.tsx':
				'{aiAvailable ? <><AgenticChatProvider /><AgenticShell /><PromptChatProvider><ChatDrawer /><PromptBar /></PromptChatProvider></> : null}\n',
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/components/AppLayout/AppLayout.tsx')
		}
	})

	it('fails when chat.ts omits promptConcept branching', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/routes/api/chat.ts': 'chat({ agentLoopStrategy: maxIterations(10) })\n',
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/routes/api/chat.ts')
		}
	})

	const delegatedChatRoute = `
import { getChatTools } from '@/services/ai/chatTools.server'
const promptConcept = 'side'
const systemPrompt = [AGENTIC_SYSTEM_PROMPT, SIDE_LAYOUT, PROMPT_FIRST_LAYOUT]
const tools = getChatTools(promptConcept, sharedPromptAutoRun)
chat({ tools, systemPrompt })
`

	it.each(['dataTools', 'readOnlyTools'])('accepts assignee registration in %s', async (arrayName) => {
		const rootDir = await createMinimalWorkspace({
			'src/services/api/serverFns.ts': 'export const getAssigneeOptions = createServerFn()',
			'src/services/ai/tools.ts': "export const getAssigneeOptionsTool = { name: 'getAssigneeOptions' }",
			'src/routes/api/chat.ts':
				arrayName === 'dataTools' ? 'const dataTools = [getAssigneeOptionsTool]' : delegatedChatRoute,
			'src/services/ai/chatTools.server.ts': 'const readOnlyTools = [getAssigneeOptionsTool]',
		})
		expect((await runEval(rootDir, 'architecture-assignee-options-tool')).pass).toBe(true)
	})

	it.each([
		['missing assignee', delegatedChatRoute, 'const readOnlyTools = [getTasksTool]'],
		[
			'unused factory',
			delegatedChatRoute.replace('chat({ tools, systemPrompt })', 'chat({ tools: [] })'),
			'const readOnlyTools = [getAssigneeOptionsTool]',
		],
		[
			'missing import',
			delegatedChatRoute.replace("import { getChatTools } from '@/services/ai/chatTools.server'", ''),
			'const readOnlyTools = [getAssigneeOptionsTool]',
		],
	])('rejects delegated assignee registration with %s', async (_case, route, factory) => {
		const rootDir = await createMinimalWorkspace({
			'src/services/api/serverFns.ts': 'export const getAssigneeOptions = createServerFn()',
			'src/services/ai/tools.ts': "export const getAssigneeOptionsTool = { name: 'getAssigneeOptions' }",
			'src/routes/api/chat.ts': route,
			'src/services/ai/chatTools.server.ts': factory,
		})
		expect((await runEval(rootDir, 'architecture-assignee-options-tool')).pass).toBe(false)
	})

	it.each([
		['complete', 'showTasksViewTool navigateToolDef', true],
		['missing views', 'navigateToolDef', false],
		['missing navigation', 'showTasksViewTool', false],
		['missing module', undefined, false],
	])('checks delegated three-UX tool wiring: %s', async (_case, factory, expected) => {
		const rootDir = await createMinimalWorkspace({
			'src/routes/api/chat.ts': delegatedChatRoute,
			...(factory === undefined ? {} : { 'src/services/ai/chatTools.server.ts': factory }),
		})
		expect((await runEval(rootDir, 'architecture-three-ux-seams')).pass).toBe(expected)
	})

	it('fails when PromptChatContext does not own useInlineDetailViews', async () => {
		const rootDir = await createMinimalWorkspace({
			'src/components/PromptChat/PromptChatContext.tsx':
				'export function PromptChatProvider({ children }) { return children }\n',
		})
		const result = await runEval(rootDir, 'architecture-three-ux-seams')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(result.files).toContain('src/components/PromptChat/PromptChatContext.tsx')
		}
	})

	const architectureFixture = FIXTURE_SKILLS.find((s) => s.id === 'tanstack-promptable-fullstack-app-template')
	const referenceFixture = FIXTURE_SKILLS.find((s) => s.id === 'reference-tech-stack')
	if (!architectureFixture || !referenceFixture) {
		throw new Error('Missing FIXTURE_SKILLS entries for architecture / reference-tech-stack')
	}

	it('fails architecture vendor-agnostic when Fixed vs swappable omits AIAdapterService / @tanstack/ai-*', async () => {
		const rootDir = await createMinimalWorkspace({
			'.agents/skills/tanstack-promptable-fullstack-app-template/SKILL.md': fixtureSkillMd(
				architectureFixture,
				'## Fixed vs swappable stack\nSwappable AI provider — no adapter contract named here.\n',
			),
		})
		const result = await runEval(rootDir, 'template-skill-vendor-agnostic')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(formatEvalFailure(result)).toMatch(/AIAdapterService|@tanstack\/ai-\*/)
		}
	})

	it.each([
		['OpenAI', 'Prefer OpenAI for this app.', /OpenAI/],
		['GOOGLE_API_KEY', 'Set GOOGLE_API_KEY.', /GOOGLE_API_KEY/],
	] as const)('fails architecture vendor-agnostic when the skill pins %s', async (_label, pinLine, expected) => {
		const rootDir = await createMinimalWorkspace({
			'.agents/skills/tanstack-promptable-fullstack-app-template/SKILL.md': fixtureSkillMd(
				architectureFixture,
				`## Fixed vs swappable stack\n\n**AI provider (adapter boundary):** any \`@tanstack/ai-*\` behind \`AIAdapterService\`. ${pinLine}\n`,
			),
		})
		const result = await runEval(rootDir, 'template-skill-vendor-agnostic')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(formatEvalFailure(result)).toMatch(expected)
		}
	})

	function referenceStackMd(aiRow: string) {
		return fixtureSkillMd(
			referenceFixture,
			`## Stack map\n\n| Concern | Choice | Primary packages / notes | Handbook |\n|---------|--------|--------------------------|----------|\n${aiRow}\n| Optional MCP | createMCPServer | @tanstack/ai-mcp | AGENTS.md §8 |\n\n## How to use these defaults\n\n5. **TanStack packages stay current:** prefer latest.\n`,
		)
	}

	it('fails reference-tech-stack-map when the AI row omits AIAdapterService', async () => {
		const rootDir = await createMinimalWorkspace({
			'.agents/skills/reference-tech-stack/SKILL.md': referenceStackMd(
				'| AI adapter | **This repository’s default:** Gemini → OpenAI | clones may pick any `@tanstack/ai-*` | AGENTS.md §8 |',
			),
		})
		const result = await runEval(rootDir, 'reference-tech-stack-map')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(formatEvalFailure(result)).toMatch(/AIAdapterService/)
		}
	})

	it('fails reference-tech-stack-map when the AI row omits this-repository labeling', async () => {
		const rootDir = await createMinimalWorkspace({
			'.agents/skills/reference-tech-stack/SKILL.md': referenceStackMd(
				'| AI adapter | **Gemini → OpenAI** | any `@tanstack/ai-*`; `AIAdapterService` | AGENTS.md §8 |',
			),
		})
		const result = await runEval(rootDir, 'reference-tech-stack-map')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(formatEvalFailure(result)).toMatch(/this repository|repo|template/i)
		}
	})

	it('fails observability-sentry-privacy-first when genAI collection is re-enabled', async () => {
		const rootDir = await createMinimalWorkspace({
			'instrument.shared.mts': privacyFirstInstrument({ genAI: '{ inputs: true, outputs: true }' }),
			'.agents/skills/observability-and-env/SKILL.md': privacyFirstObservabilitySkill(),
		})
		const result = await runEval(rootDir, 'observability-sentry-privacy-first')
		expect(result.pass).toBe(false)
		if (!result.pass) {
			expect(formatEvalFailure(result)).toMatch(/genAI/)
		}
	})

	it('fails observability-sentry-privacy-first when cookies, mcp, or databaseQueryData are re-enabled', async () => {
		const cases = [
			{ patch: { cookies: 'true' }, expect: /cookies/ },
			{ patch: { mcp: '{ inputs: true, outputs: true }' }, expect: /mcp/ },
			{ patch: { databaseQueryData: 'true' }, expect: /databaseQueryData/ },
		] as const
		for (const testCase of cases) {
			const rootDir = await createMinimalWorkspace({
				'instrument.shared.mts': privacyFirstInstrument(testCase.patch),
				'.agents/skills/observability-and-env/SKILL.md': privacyFirstObservabilitySkill(),
			})
			const result = await runEval(rootDir, 'observability-sentry-privacy-first')
			expect(result.pass, `expected failure for ${JSON.stringify(testCase.patch)}`).toBe(false)
			if (!result.pass) {
				expect(formatEvalFailure(result)).toMatch(testCase.expect)
			}
		}
	})

	it('sentryPrivacyCollectionViolations reports every missing opt-out', () => {
		const violations = sentryPrivacyCollectionViolations('Sentry.init({ dataCollection: {} })', 'fixture')
		expect(violations.join('\n')).toMatch(/userInfo/)
		expect(violations.join('\n')).toMatch(/cookies/)
		expect(violations.join('\n')).toMatch(/httpBodies/)
		expect(violations.join('\n')).toMatch(/genAI/)
		expect(violations.join('\n')).toMatch(/mcp/)
		expect(violations.join('\n')).toMatch(/databaseQueryData/)
	})
})

function privacyFirstDataCollection(overrides: Record<string, string> = {}) {
	const fields = {
		userInfo: 'false',
		cookies: 'false',
		httpBodies: '[]',
		genAI: '{ inputs: false, outputs: false }',
		mcp: '{ inputs: false, outputs: false }',
		databaseQueryData: 'false',
		...overrides,
	}
	return `dataCollection: {
			userInfo: ${fields.userInfo},
			cookies: ${fields.cookies},
			httpBodies: ${fields.httpBodies},
			genAI: ${fields.genAI},
			mcp: ${fields.mcp},
			databaseQueryData: ${fields.databaseQueryData},
		}`
}

function privacyFirstInstrument(overrides: Record<string, string> = {}) {
	return `export function initSentry() {
	Sentry.init({
		${privacyFirstDataCollection(overrides)},
	})
}
`
}

function privacyFirstObservabilitySkill() {
	const observability = FIXTURE_SKILLS.find((skill) => skill.id === 'observability-and-env')
	if (!observability) {
		throw new Error('Missing observability-and-env fixture skill')
	}
	return fixtureSkillMd(
		observability,
		`## Key invariants

6. **Privacy-first error tracking** — set an explicit dataCollection opt-out.

\`\`\`typescript
Sentry.init({
  ${privacyFirstDataCollection()},
})
\`\`\`
`,
	)
}
