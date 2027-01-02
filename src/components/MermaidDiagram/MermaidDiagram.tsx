import { Text, useComputedColorScheme } from '@mantine/core'
import { useEffect, useId, useRef, useState } from 'react'
import { isPlausibleMermaidSource, sanitizeMermaidSource } from '@/utils/mermaidSource'
import styles from './MermaidDiagram.module.css'

interface MermaidDiagramProps {
	source: string
	title?: string
}

/** Site-wide Mermaid snapshot. Theme follows the color scheme on each render. */
const SITE_CONFIG = {
	startOnLoad: false,
	securityLevel: 'strict' as const,
	imageLabels: false,
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined

function loadMermaid() {
	mermaidReady ??= import('mermaid').then(({ default: mermaid }) => {
		mermaid.initialize(SITE_CONFIG)
		return mermaid
	})
	return mermaidReady
}

/**
 * Strict mermaid diagram for chat fences and A2UI catalog nodes.
 * Invalid or unsafe source falls back to a plain code block.
 * The SVG host stays mounted so a later valid source or theme change can recover.
 */
export function MermaidDiagram({ source, title }: MermaidDiagramProps) {
	const hostRef = useRef<HTMLDivElement>(null)
	const renderId = useId().replace(/:/g, '')
	const colorScheme = useComputedColorScheme('light')
	const cleaned = sanitizeMermaidSource(source)
	const [failed, setFailed] = useState(!isPlausibleMermaidSource(cleaned))

	useEffect(() => {
		let cancelled = false
		const host = hostRef.current
		if (!host) return

		if (!isPlausibleMermaidSource(cleaned)) {
			host.replaceChildren()
			setFailed(true)
			return
		}

		setFailed(false)
		void (async () => {
			try {
				const mermaid = await loadMermaid()
				const theme = colorScheme === 'dark' ? ('dark' as const) : ('default' as const)
				const { svg, bindFunctions } = await mermaid.render(`mmd-${renderId}`, cleaned, {
					config: { theme },
				})
				if (cancelled || !hostRef.current) return
				const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
				const svgNode = parsed.documentElement
				if (svgNode.querySelector('parsererror') || svgNode.tagName.toLowerCase() !== 'svg') {
					throw new Error('Invalid mermaid SVG')
				}
				hostRef.current.replaceChildren(document.importNode(svgNode, true))
				bindFunctions?.(hostRef.current)
				setFailed(false)
			} catch {
				if (cancelled || !hostRef.current) return
				hostRef.current.replaceChildren()
				setFailed(true)
			}
		})()

		return () => {
			cancelled = true
		}
	}, [cleaned, colorScheme, renderId])

	return (
		<div className={styles.root}>
			{title && !failed ? (
				<Text size="sm" fw={600} mb={4}>
					{title}
				</Text>
			) : null}
			{failed ? (
				<>
					<pre className={styles.fallback}>
						<code>{cleaned || source}</code>
					</pre>
					<Text size="xs" c="dimmed" className={styles.notice}>
						This diagram could not be drawn.
					</Text>
				</>
			) : null}
			<div
				ref={hostRef}
				className={styles.diagram}
				data-testid="mermaid-diagram"
				hidden={failed}
				aria-hidden={failed}
			/>
		</div>
	)
}
