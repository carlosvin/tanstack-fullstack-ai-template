/**
 * Strict mermaid source helpers for model-authored fences and host-built A2UI diagrams.
 * Strip HTML labels, script URLs, and click targets before mermaid renders.
 */

const MAX_SOURCE = 8_000

/** Remove HTML tags, javascript: URLs, and click / callback lines from mermaid source. */
export function sanitizeMermaidSource(source: string): string {
	const clipped = source.length > MAX_SOURCE ? `${source.slice(0, MAX_SOURCE)}\n` : source
	return clipped
		.replace(/<[^>]*>/g, '')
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
