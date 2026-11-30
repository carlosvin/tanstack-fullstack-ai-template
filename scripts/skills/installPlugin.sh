#!/usr/bin/env bash

# Install the full Agent Plugin `tanstack-promptable-fullstack` (skills + MCP).
# No repo clone required for Claude Code / Codex / Cursor local staging.
#
# Preferred one-liners (pick your harness):
#   claude plugin install tanstack-promptable-fullstack --marketplace carlosvin/tanstack-fullstack-ai-template
#   codex plugin marketplace add carlosvin/tanstack-fullstack-ai-template
#   codex plugin add tanstack-promptable-fullstack@tanstack-fullstack-marketplace
#   curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
#
# From a checkout:
#   pnpm skills:plugin-install

set -euo pipefail

REPO="${PLUGIN_INSTALL_REPO:-carlosvin/tanstack-fullstack-ai-template}"
REF="${PLUGIN_INSTALL_REF:-main}"
PLUGIN_NAME="tanstack-promptable-fullstack"
MARKETPLACE_NAME="tanstack-fullstack-marketplace"
TARGET_DIR="${PLUGIN_INSTALL_DIR:-${HOME}/.cursor/plugins/local/${PLUGIN_NAME}}"

INSTALL_CLAUDE=1
INSTALL_CODEX=1
INSTALL_CURSOR=1
AGENTS_FILTER=()

LOCAL_PLUGIN_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
	SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
	REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
	LOCAL_PLUGIN_DIR="${REPO_ROOT}/plugin"
fi

STAGING_DIR=""
PLUGIN_SOURCE=""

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

  -a, --agent <name>   Only this harness (repeatable): claude-code | claude | codex | cursor
  --claude-only        Shortcut for -a claude-code
  --codex-only         Shortcut for -a codex
  --cursor-only        Shortcut for -a cursor
  -h, --help           Show this help

No-clone harness CLIs (prefer these when available):
  claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}
  codex plugin marketplace add ${REPO}
  codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}

This script also stages Cursor's local plugin at:
  ${TARGET_DIR}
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
					cursor) AGENTS_FILTER+=("cursor") ;;
					*)
						echo "Error: unknown agent '$2' (use claude-code, codex, or cursor)" >&2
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
			--cursor-only)
				AGENTS_FILTER+=("cursor")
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
		INSTALL_CURSOR=0
		local a
		for a in "${AGENTS_FILTER[@]}"; do
			case "${a}" in
				claude-code) INSTALL_CLAUDE=1 ;;
				codex) INSTALL_CODEX=1 ;;
				cursor) INSTALL_CURSOR=1 ;;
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
	if [[ -n "${LOCAL_PLUGIN_DIR}" && -f "${LOCAL_PLUGIN_DIR}/plugin.json" ]]; then
		PLUGIN_SOURCE="${LOCAL_PLUGIN_DIR}"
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

install_cursor_local() {
	if [[ "${INSTALL_CURSOR}" -ne 1 ]]; then
		return 0
	fi

	resolve_plugin_source

	echo "Installing Cursor local Agent Plugin '${PLUGIN_NAME}' → ${TARGET_DIR}"
	copy_plugin_tree "${PLUGIN_SOURCE}" "${TARGET_DIR}"

	if [[ ! -f "${TARGET_DIR}/plugin.json" ]]; then
		echo "Error: install incomplete — missing ${TARGET_DIR}/plugin.json" >&2
		exit 1
	fi

	local version
	version="$(grep -o '"version": "[^"]*"' "${TARGET_DIR}/plugin.json" | head -1 | cut -d'"' -f4)"
	echo "Installed Cursor plugin ${PLUGIN_NAME} (${version})."
	echo "Reload Cursor (Developer: Reload Window), or import marketplace ${REPO} in Customize → Plugins."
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
	if [[ "${INSTALL_CURSOR}" -eq 1 ]]; then
		attempted=1
		install_cursor_local
	fi

	if [[ "${attempted}" -eq 0 ]]; then
		echo "Error: nothing to install." >&2
		exit 1
	fi

	echo
	echo "Full plugin install paths (no clone):"
	echo "  Claude Code: claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}"
	echo "  Codex:       codex plugin marketplace add ${REPO} && codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}"
	echo "  Cursor:      Customize → add marketplace ${REPO} → install ${PLUGIN_NAME}"
	echo "               or this script (local plugins folder)"
}

main "$@"
