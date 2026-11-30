#!/usr/bin/env bash

# Install tanstack-promptable-fullstack for external users — no repo clone required.
#
# Portable path (any Agent Skills harness — preferred):
#   npx skills add carlosvin/tanstack-fullstack-ai-template
#   npx skills add carlosvin/tanstack-fullstack-ai-template -a cursor -a claude-code
#   npx skills add carlosvin/tanstack-fullstack-ai-template -g
#
# This script (skills to your harnesses + optional Cursor Agent Plugin / MCP):
#   curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
#   curl -fsSL .../installPlugin.sh | bash -s -- -a claude-code -a cursor
#   curl -fsSL .../installPlugin.sh | bash -s -- --skills-only -a codex
#   curl -fsSL .../installPlugin.sh | bash -s -- --cursor-only
#
# From a checkout:
#   pnpm skills:plugin-install
#   ./scripts/skills/installPlugin.sh -a cursor -a claude-code

set -euo pipefail

REPO="${PLUGIN_INSTALL_REPO:-carlosvin/tanstack-fullstack-ai-template}"
REF="${PLUGIN_INSTALL_REF:-main}"
PLUGIN_NAME="tanstack-promptable-fullstack"
TARGET_DIR="${PLUGIN_INSTALL_DIR:-${HOME}/.cursor/plugins/local/${PLUGIN_NAME}}"

INSTALL_SKILLS=1
INSTALL_CURSOR_PLUGIN=1
SKILLS_GLOBAL=0
AGENT_ARGS=()
SKILLS_EXTRA_ARGS=()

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

  -a, --agent <name>   Target harness for skills (repeatable). Examples: cursor, claude-code, codex
  -g, --global         Install skills for your user account (skills CLI -g)
  --all-agents         Pass --all to skills (every supported agent, no confirmation)
  --skills-only        Only run npx skills (skip Cursor local Agent Plugin / MCP)
  --cursor-only        Only install Cursor local Agent Plugin / MCP (skip npx skills)
  -h, --help           Show this help

No-clone examples:
  npx skills add ${REPO}
  npx skills add ${REPO} -a cursor -a claude-code
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/skills/installPlugin.sh | bash
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/skills/installPlugin.sh | bash -s -- -a claude-code
EOF
}

parse_args() {
	while [[ $# -gt 0 ]]; do
		case "$1" in
			-a | --agent)
				[[ $# -ge 2 ]] || {
					echo "Error: $1 requires a value" >&2
					exit 1
				}
				AGENT_ARGS+=(-a "$2")
				shift 2
				;;
			-g | --global)
				SKILLS_GLOBAL=1
				shift
				;;
			--all-agents)
				SKILLS_EXTRA_ARGS+=(--all)
				shift
				;;
			--skills-only)
				INSTALL_CURSOR_PLUGIN=0
				shift
				;;
			--cursor-only)
				INSTALL_SKILLS=0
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
}

install_skills() {
	if [[ "${INSTALL_SKILLS}" -ne 1 ]]; then
		return 0
	fi

	if ! have_cmd npx; then
		echo "Error: npx is required to install skills into harnesses." >&2
		echo "Install Node.js, or use: npx skills add ${REPO}" >&2
		exit 1
	fi

	local cmd=(npx --yes skills add "${REPO}" -y)
	if [[ "${SKILLS_GLOBAL}" -eq 1 ]]; then
		cmd+=(-g)
	fi
	if [[ ${#AGENT_ARGS[@]} -gt 0 ]]; then
		cmd+=("${AGENT_ARGS[@]}")
	fi
	if [[ ${#SKILLS_EXTRA_ARGS[@]} -gt 0 ]]; then
		cmd+=("${SKILLS_EXTRA_ARGS[@]}")
	fi

	echo "Installing skills into harness(es) via: ${cmd[*]}"
	"${cmd[@]}"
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
		echo "Error: git is required to fetch the Cursor plugin package when not run from a repo checkout." >&2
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

should_install_cursor_plugin() {
	if [[ "${INSTALL_CURSOR_PLUGIN}" -ne 1 ]]; then
		return 1
	fi
	# Always allow explicit cursor-only / default when ~/.cursor exists or agent list includes cursor.
	if [[ -d "${HOME}/.cursor" ]]; then
		return 0
	fi
	local arg
	for arg in "${AGENT_ARGS[@]+"${AGENT_ARGS[@]}"}"; do
		if [[ "${arg}" == "cursor" ]]; then
			return 0
		fi
	done
	# No Cursor profile and not targeting cursor — skip MCP package quietly.
	echo "Skipping Cursor local Agent Plugin (no ~/.cursor). Skills install still covers harness skills."
	return 1
}

install_cursor_plugin() {
	if ! should_install_cursor_plugin; then
		return 0
	fi

	resolve_plugin_source

	echo "Installing Cursor Agent Plugin '${PLUGIN_NAME}' → ${TARGET_DIR}"
	copy_plugin_tree "${PLUGIN_SOURCE}" "${TARGET_DIR}"

	if [[ ! -f "${TARGET_DIR}/plugin.json" ]]; then
		echo "Error: install incomplete — missing ${TARGET_DIR}/plugin.json" >&2
		exit 1
	fi

	local version
	version="$(grep -o '"version": "[^"]*"' "${TARGET_DIR}/plugin.json" | head -1 | cut -d'"' -f4)"
	echo "Installed Cursor plugin ${PLUGIN_NAME} (${version}). Reload Cursor (Developer: Reload Window)."
}

main() {
	parse_args "$@"

	if [[ "${INSTALL_SKILLS}" -ne 1 && "${INSTALL_CURSOR_PLUGIN}" -ne 1 ]]; then
		echo "Error: nothing to install (both skills and Cursor plugin disabled)." >&2
		exit 1
	fi

	install_skills
	install_cursor_plugin

	echo
	echo "Done. Prefer the no-clone skills command directly next time:"
	echo "  npx skills add ${REPO}"
	echo "  npx skills add ${REPO} -a cursor -a claude-code"
}

main "$@"
