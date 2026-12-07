/**
 * Strict mermaid source helpers for model-authored fences and host-built A2UI diagrams.
 * Strip HTML labels, script URLs, and click targets before mermaid renders.
 */

const MAX_SOURCE = 8_000

/** HTML tags only — keep Mermaid arrows like `<-->` and `<--`. */
const HTML_TAG_RE = /<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^>]*)?>/g

/** Remove HTML tags, javascript: URLs, and click / callback lines from mermaid source. */
export function sanitizeMermaidSource(source: string): string {
	const clipped = source.length > MAX_SOURCE ? `${source.slice(0, MAX_SOURCE)}\n` : source
	return clipped
		.replace(HTML_TAG_RE, '')
		.replace(/javascript\s*:/gi, '')
		.replace(/^\s*click\b.*$/gim, '')
		.replace(/^\s*call\b.*$/gim, '')
		.trim()
}

/** True when the source looks like a mermaid diagram header after sanitize. */
export function isPlausibleMermaidSource(source: string): boolean {
	const cleaned = sanitizeMermaidSource(source)
	if (cleaned.length < 3) return false
	return /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|mindmap|timeline|gitGraph|journey|quadrantChart|xychart(?:-beta)?|block(?:-beta)?|sankey(?:-beta)?|requirementDiagram|C4Context)\b/m.test(
		cleaned,
	)
}

/**
 * True when `markdown` contains a closed fenced mermaid block whose body matches `source`.
 * Incomplete fences at EOF stay text (shared markdown: closed fences only).
 */
export function isClosedMermaidFence(markdown: string, source: string): boolean {
	const body = source.replace(/\n$/, '')
	const openRe = /(^|\n)([`~]{3,})[ \t]*mermaid[^\n]*\n/gi
	for (const match of markdown.matchAll(openRe)) {
		const marker = match[2]
		if (!marker || match.index === undefined) continue
		const contentStart = match.index + match[0].length
		const lines = markdown.slice(contentStart).split('\n')
		const endLine = lines.indexOf(marker)
		if (endLine < 0) continue
		const closedBody = lines.slice(0, endLine).join('\n')
		if (closedBody === body) return true
	}
	return false
}
