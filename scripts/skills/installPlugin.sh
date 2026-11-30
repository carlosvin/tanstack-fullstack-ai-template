#!/usr/bin/env bash

# Install the full Agent Plugin `tanstack-promptable-fullstack` (skills + MCP).
# No repo clone required for Claude / Codex / Copilot / Cursor / OpenCode staging.
#
# Preferred one-liners (pick your harness):
#   claude plugin install tanstack-promptable-fullstack --marketplace carlosvin/tanstack-fullstack-ai-template
#   codex plugin marketplace add carlosvin/tanstack-fullstack-ai-template
#   codex plugin add tanstack-promptable-fullstack@tanstack-fullstack-marketplace
#   copilot plugin marketplace add carlosvin/tanstack-fullstack-ai-template
#   copilot plugin install tanstack-promptable-fullstack@tanstack-fullstack-marketplace
#   curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
#
# From a checkout:
#   pnpm skills:plugin-install

set -euo pipefail

REPO="${PLUGIN_INSTALL_REPO:-carlosvin/tanstack-fullstack-ai-template}"
REF="${PLUGIN_INSTALL_REF:-main}"
PLUGIN_NAME="tanstack-promptable-fullstack"
MARKETPLACE_NAME="tanstack-fullstack-marketplace"
CURSOR_TARGET="${PLUGIN_INSTALL_DIR:-${HOME}/.cursor/plugins/local/${PLUGIN_NAME}}"
AGENTS_TARGET="${PLUGIN_INSTALL_AGENTS_DIR:-${HOME}/.agents/plugins/${PLUGIN_NAME}}"

INSTALL_CLAUDE=1
INSTALL_CODEX=1
INSTALL_COPILOT=1
INSTALL_CURSOR=1
INSTALL_OPENCODE=1
AGENTS_FILTER=()

LOCAL_PLUGIN_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
	SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
	REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
	LOCAL_PLUGIN_DIR="${REPO_ROOT}/plugin"
fi

STAGING_DIR=""
PLUGIN_SOURCE=""
SOURCE_RESOLVED=0

have_cmd() {
	command -v "$1" >/dev/null 2>&1
}

cleanup() {
	if [[ -n "${STAGING_DIR}" && -d "${STAGING_DIR}" ]]; then
		rm -rf "${STAGING_DIR}"
	fi
}
trap cleanup EXIT

usage() {
	cat <<EOF
Usage: installPlugin.sh [options]

Installs the full Agent Plugin (${PLUGIN_NAME}) — skills + architecture MCP.

  -a, --agent <name>   Only this harness (repeatable):
                       claude-code | claude | codex | copilot | cursor | opencode
  --claude-only        Shortcut for -a claude-code
  --codex-only         Shortcut for -a codex
  --copilot-only       Shortcut for -a copilot
  --cursor-only        Shortcut for -a cursor
  --opencode-only      Shortcut for -a opencode
  -h, --help           Show this help

No-clone harness CLIs (prefer these when available):
  claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}
  codex plugin marketplace add ${REPO}
  codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}
  copilot plugin marketplace add ${REPO}
  copilot plugin install ${PLUGIN_NAME}@${MARKETPLACE_NAME}

This script also stages local plugin folders at:
  Cursor:   ${CURSOR_TARGET}
  OpenCode: ${AGENTS_TARGET}  (needs @hamzaibili/opencode-agent-plugins or equivalent)
EOF
}

wants_agent() {
	local name="$1"
	if [[ ${#AGENTS_FILTER[@]} -eq 0 ]]; then
		return 0
	fi
	local a
	for a in "${AGENTS_FILTER[@]}"; do
		if [[ "${a}" == "${name}" ]]; then
			return 0
		fi
	done
	return 1
}

parse_args() {
	while [[ $# -gt 0 ]]; do
		case "$1" in
			-a | --agent)
				[[ $# -ge 2 ]] || {
					echo "Error: $1 requires a value" >&2
					exit 1
				}
				case "$2" in
					claude | claude-code) AGENTS_FILTER+=("claude-code") ;;
					codex) AGENTS_FILTER+=("codex") ;;
					copilot | vscode | vs-code) AGENTS_FILTER+=("copilot") ;;
					cursor) AGENTS_FILTER+=("cursor") ;;
					opencode | open-code) AGENTS_FILTER+=("opencode") ;;
					*)
						echo "Error: unknown agent '$2' (use claude-code, codex, copilot, cursor, or opencode)" >&2
						exit 1
						;;
				esac
				shift 2
				;;
			--claude-only)
				AGENTS_FILTER+=("claude-code")
				shift
				;;
			--codex-only)
				AGENTS_FILTER+=("codex")
				shift
				;;
			--copilot-only)
				AGENTS_FILTER+=("copilot")
				shift
				;;
			--cursor-only)
				AGENTS_FILTER+=("cursor")
				shift
				;;
			--opencode-only)
				AGENTS_FILTER+=("opencode")
				shift
				;;
			-h | --help)
				usage
				exit 0
				;;
			*)
				echo "Error: unknown option: $1" >&2
				usage >&2
				exit 1
				;;
		esac
	done

	if [[ ${#AGENTS_FILTER[@]} -gt 0 ]]; then
		INSTALL_CLAUDE=0
		INSTALL_CODEX=0
		INSTALL_COPILOT=0
		INSTALL_CURSOR=0
		INSTALL_OPENCODE=0
		local a
		for a in "${AGENTS_FILTER[@]}"; do
			case "${a}" in
				claude-code) INSTALL_CLAUDE=1 ;;
				codex) INSTALL_CODEX=1 ;;
				copilot) INSTALL_COPILOT=1 ;;
				cursor) INSTALL_CURSOR=1 ;;
				opencode) INSTALL_OPENCODE=1 ;;
			esac
		done
	fi
}

copy_plugin_tree() {
	local src="$1"
	local dest="$2"
	mkdir -p "$(dirname "${dest}")"
	rm -rf "${dest}"
	mkdir -p "${dest}"
	if have_cmd rsync; then
		rsync -a --exclude node_modules --exclude .DS_Store "${src}/" "${dest}/"
	else
		cp -R "${src}/." "${dest}/"
	fi
}

resolve_plugin_source() {
	if [[ "${SOURCE_RESOLVED}" -eq 1 ]]; then
		return 0
	fi

	if [[ -n "${LOCAL_PLUGIN_DIR}" && -f "${LOCAL_PLUGIN_DIR}/plugin.json" ]]; then
		PLUGIN_SOURCE="${LOCAL_PLUGIN_DIR}"
		SOURCE_RESOLVED=1
		return 0
	fi

	if ! have_cmd git; then
		echo "Error: git is required to fetch the plugin when not run from a repo checkout." >&2
		exit 1
	fi

	STAGING_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tanstack-plugin-install.XXXXXX")"
	echo "Fetching ${REPO}@${REF} (sparse: plugin/)..." >&2
	git clone --depth 1 --filter=blob:none --sparse "https://github.com/${REPO}.git" "${STAGING_DIR}/repo" >&2
	git -C "${STAGING_DIR}/repo" sparse-checkout set plugin >&2
	if [[ "${REF}" != "main" && "${REF}" != "master" ]]; then
		git -C "${STAGING_DIR}/repo" fetch --depth 1 origin "${REF}" >&2
		git -C "${STAGING_DIR}/repo" checkout "${REF}" >&2
	fi

	if [[ ! -f "${STAGING_DIR}/repo/plugin/plugin.json" ]]; then
		echo "Error: plugin/plugin.json missing after sparse clone of ${REPO}@${REF}." >&2
		exit 1
	fi

	PLUGIN_SOURCE="${STAGING_DIR}/repo/plugin"
	SOURCE_RESOLVED=1
}

install_claude() {
	if [[ "${INSTALL_CLAUDE}" -ne 1 ]]; then
		return 0
	fi
	if ! have_cmd claude; then
		echo "Skipping Claude Code (claude CLI not on PATH)."
		return 0
	fi
	echo "Installing via Claude Code plugin CLI..."
	claude plugin install "${PLUGIN_NAME}" --marketplace "${REPO}"
}

install_codex() {
	if [[ "${INSTALL_CODEX}" -ne 1 ]]; then
		return 0
	fi
	if ! have_cmd codex; then
		echo "Skipping Codex (codex CLI not on PATH)."
		return 0
	fi
	echo "Installing via Codex plugin CLI..."
	codex plugin marketplace add "${REPO}"
	codex plugin add "${PLUGIN_NAME}@${MARKETPLACE_NAME}"
}

install_copilot() {
	if [[ "${INSTALL_COPILOT}" -ne 1 ]]; then
		return 0
	fi
	if ! have_cmd copilot; then
		echo "Skipping Copilot CLI (copilot not on PATH). VS Code: Chat → Customize → Plugins → add marketplace ${REPO}."
		return 0
	fi
	echo "Installing via Copilot CLI..."
	copilot plugin marketplace add "${REPO}"
	copilot plugin install "${PLUGIN_NAME}@${MARKETPLACE_NAME}"
}

stage_local_plugin() {
	local dest="$1"
	local label="$2"
	resolve_plugin_source
	echo "Installing ${label} Agent Plugin '${PLUGIN_NAME}' → ${dest}"
	copy_plugin_tree "${PLUGIN_SOURCE}" "${dest}"
	if [[ ! -f "${dest}/plugin.json" ]]; then
		echo "Error: install incomplete — missing ${dest}/plugin.json" >&2
		exit 1
	fi
	local version
	version="$(grep -o '"version": "[^"]*"' "${dest}/plugin.json" | head -1 | cut -d'"' -f4)"
	echo "Installed ${label} plugin ${PLUGIN_NAME} (${version})."
}

install_cursor_local() {
	if [[ "${INSTALL_CURSOR}" -ne 1 ]]; then
		return 0
	fi
	stage_local_plugin "${CURSOR_TARGET}" "Cursor local"
	echo "Reload Cursor (Developer: Reload Window), or import marketplace ${REPO} in Customize → Plugins."
}

install_opencode_local() {
	if [[ "${INSTALL_OPENCODE}" -ne 1 ]]; then
		return 0
	fi
	stage_local_plugin "${AGENTS_TARGET}" "OpenCode (~/.agents/plugins)"
	echo "OpenCode has no built-in Agent Plugins marketplace. Either:"
	echo "  1) Use a community client that loads ~/.agents/plugins (e.g. @hamzaibili/opencode-agent-plugins), or"
	echo "  2) Skills-only: npx skills add ${REPO} -a opencode -y"
}

main() {
	parse_args "$@"

	local attempted=0
	if [[ "${INSTALL_CLAUDE}" -eq 1 ]]; then
		attempted=1
		install_claude || echo "Warning: Claude Code plugin install failed; see command above." >&2
	fi
	if [[ "${INSTALL_CODEX}" -eq 1 ]]; then
		attempted=1
		install_codex || echo "Warning: Codex plugin install failed; see command above." >&2
	fi
	if [[ "${INSTALL_COPILOT}" -eq 1 ]]; then
		attempted=1
		install_copilot || echo "Warning: Copilot plugin install failed; see command above." >&2
	fi
	if [[ "${INSTALL_CURSOR}" -eq 1 ]]; then
		attempted=1
		install_cursor_local
	fi
	if [[ "${INSTALL_OPENCODE}" -eq 1 ]]; then
		attempted=1
		install_opencode_local
	fi

	if [[ "${attempted}" -eq 0 ]]; then
		echo "Error: nothing to install." >&2
		exit 1
	fi

	echo
	echo "Full plugin install paths (no clone):"
	echo "  Claude Code: claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}"
	echo "  Codex:       codex plugin marketplace add ${REPO} && codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}"
	echo "  Copilot CLI: copilot plugin marketplace add ${REPO} && copilot plugin install ${PLUGIN_NAME}@${MARKETPLACE_NAME}"
	echo "  VS Code:     Copilot Chat → Customize → Plugins → add marketplace ${REPO} → install ${PLUGIN_NAME}"
	echo "  Cursor:      Customize → add marketplace ${REPO} → install ${PLUGIN_NAME}"
	echo "  OpenCode:    stage ~/.agents/plugins (this script --opencode-only) + community plugin client, or skills-only via npx skills"
}

main "$@"
