import { defineConfig, devices } from '@playwright/test'

const e2eAuthSecret = 'e2e-test-secret-at-least-32-bytes!!'

const sharedWebServerEnv = {
	NODE_ENV: 'production',
	OPENAI_API_KEY: 'sk-e2e-placeholder',
	// Must match e2e/auth.ts E2E_AUTH_JWT_SECRET so Alice fixtures verify even when
	// reuseExistingServer reuses a process that was started with the same secret.
	AUTH_JWT_SECRET: e2eAuthSecret,
	REPOSITORY_TYPE: 'seed',
}

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: 1,
	reporter: 'html',
	use: {
		baseURL: 'http://localhost:3000',
		screenshot: 'only-on-failure',
		trace: 'on-first-retry',
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
		},
	],
	webServer: [
		{
			// Production avoids Vite/devtools interfering with Mantine Menu portals.
			// `pnpm test:e2e` builds first so start loads current output.
			command: 'pnpm start',
			url: 'http://localhost:3000',
			reuseExistingServer: true,
			timeout: 60_000,
			env: sharedWebServerEnv,
		},
		{
			command: 'PROMPT_CONCEPT=agentic PORT=3001 pnpm start',
			url: 'http://localhost:3001',
			reuseExistingServer: true,
			timeout: 60_000,
			env: {
				...sharedWebServerEnv,
				PROMPT_CONCEPT: 'agentic',
				PORT: '3001',
			},
		},
		{
			command: 'PROMPT_CONCEPT=prompt-first PORT=3002 pnpm start',
			url: 'http://localhost:3002',
			reuseExistingServer: true,
			timeout: 60_000,
			env: {
				...sharedWebServerEnv,
				PROMPT_CONCEPT: 'prompt-first',
				PORT: '3002',
			},
		},
	],
})
