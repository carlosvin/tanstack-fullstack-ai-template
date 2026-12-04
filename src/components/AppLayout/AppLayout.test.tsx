import { MantineProvider } from '@mantine/core'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AppLayout } from '@/components/AppLayout/AppLayout'
import type { ShellSession } from '@/services/schemas/shellSession'

const shellSession = {
	app: { name: 'TaskHub', version: '1.0.0' },
	promptConcept: 'side',
} as ShellSession

async function renderAppLayout() {
	const rootRoute = createRootRoute({
		component: () => (
			<MantineProvider>
				<AppLayout shellSession={shellSession}>
					<div>Main content</div>
				</AppLayout>
			</MantineProvider>
		),
	})
	const tasksRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: '/tasks',
		component: () => null,
	})
	const router = createRouter({
		routeTree: rootRoute.addChildren([tasksRoute]),
		history: createMemoryHistory({ initialEntries: ['/'] }),
		defaultPreload: 'intent',
		defaultPreloadStaleTime: 0,
	})

	await act(async () => {
		render(<RouterProvider router={router} />)
		await router.load()
	})

	return router
}

/** jsdom 31 hides `hiddenFrom="sm"` at its fixed 1024px viewport, and the accessible name is empty while `display: none`. */
function getNavToggle() {
	const burger = document.querySelector('button[aria-label="Toggle navigation"]')
	if (!(burger instanceof HTMLButtonElement)) throw new Error('Toggle navigation button not found')
	return burger
}

describe('AppLayout', () => {
	it('keeps the mobile nav open through intent preload until the route changes', async () => {
		const router = await renderAppLayout()
		const burger = getNavToggle()

		fireEvent.click(burger)
		expect(burger.getAttribute('aria-expanded')).toBe('true')

		const tasksLink = screen.getByRole('link', { name: /tasks/i })
		fireEvent.mouseEnter(tasksLink)
		await act(async () => {
			await router.preloadRoute({ to: '/tasks' })
		})

		expect(burger.getAttribute('aria-expanded')).toBe('true')
		expect(router.state.location.pathname).toBe('/')

		await act(async () => {
			fireEvent.click(tasksLink)
			await router.load()
		})

		expect(router.state.location.pathname).toBe('/tasks')
		expect(burger.getAttribute('aria-expanded')).toBe('false')
	})

	it('closes the mobile nav when the pathname changes without a nav click', async () => {
		const router = await renderAppLayout()
		const burger = getNavToggle()

		fireEvent.click(burger)
		expect(burger.getAttribute('aria-expanded')).toBe('true')

		await act(async () => {
			await router.navigate({ to: '/tasks' })
		})

		expect(router.state.location.pathname).toBe('/tasks')
		expect(burger.getAttribute('aria-expanded')).toBe('false')
	})
})
