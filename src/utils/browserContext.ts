import type { BrowserContext } from '@/services/schemas/schemas'

/** Snapshot of browser location and locale for the chat API (captured at submit time). */
export function captureBrowserContext(): BrowserContext {
	const url = new URL(window.location.href)
	if (url.searchParams.has('prompt') || url.searchParams.has('promptMode')) {
		url.searchParams.delete('prompt')
		url.searchParams.delete('promptMode')
	}
	return {
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		locale: navigator.language,
		currentTime: new Date().toISOString(),
		currentPathname: window.location.pathname,
		currentSearch: url.search,
		currentHref: url.href,
	}
}

/** Location-free snapshot for the agentic shell: one route, nothing to resolve from a URL. */
export function captureAgenticBrowserContext(): BrowserContext {
	return {
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		locale: navigator.language,
		currentTime: new Date().toISOString(),
		surface: 'agentic',
	}
}
