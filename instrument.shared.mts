/**
 * Shared Sentry init for the web server entry (`instrument.server.mts`).
 * All values are pre-resolved by the caller — no `process.env` reads inside.
 */
import * as Sentry from '@sentry/tanstackstart-react'

import type { DeploymentEnv } from './instrument.env.shared.mts'

export interface InitSentryOptions {
	serverName: string
	dsn: string | undefined
	environment: DeploymentEnv
	release?: string
}

/**
 * Initialize Sentry for the server runtime. No-op when no DSN is set.
 */
export function initSentry({ serverName, dsn, environment, release }: InitSentryOptions): void {
	if (!dsn) {
		if (environment !== 'development') {
			console.warn(`[observability] SENTRY_DSN is not set — server-side Sentry is disabled (${environment}).`)
		}
		return
	}

	Sentry.init({
		dsn,
		environment,
		serverName,
		...(release ? { release } : {}),
		// Privacy-first: Sentry 11 defaults collect user identity, bodies, and
		// GenAI content. Opt out of automatic PII categories; setUser() / tags
		// you attach explicitly still send. Do not set sendDefaultPii (removed
		// in v11) and do not leave dataCollection unset.
		dataCollection: {
			userInfo: false,
			cookies: false,
			httpHeaders: {
				request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
				response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
			},
			httpBodies: [],
			urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
			genAI: { inputs: false, outputs: false },
			mcp: { inputs: false, outputs: false },
			databaseQueryData: false,
			graphQL: { document: false, variables: false },
			queues: false,
		},
		tracesSampleRate: environment === 'production' ? 0.1 : 1.0,
	})
}
