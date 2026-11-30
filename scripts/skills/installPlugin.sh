#!/usr/bin/env bash

# Install the Agent Plugin `tanstack-promptable-fullstack` into Cursor's local plugins folder.
#
# Preferred one-liner (no repo checkout required):
#   curl -fsSL https://raw.githubusercontent.com/carlosvin/tanstack-fullstack-ai-template/main/scripts/skills/installPlugin.sh | bash
#
# From a checkout of this repo:
#   pnpm skills:plugin-install
#   ./scripts/skills/installPlugin.sh
#
# Skills-only (any harness, no MCP):
#   npx skills add carlosvin/tanstack-fullstack-ai-template

set -euo pipefail

REPO="${PLUGIN_INSTALL_REPO:-carlosvin/tanstack-fullstack-ai-template}"
REF="${PLUGIN_INSTALL_REF:-main}"
PLUGIN_NAME="tanstack-promptable-fullstack"
TARGET_DIR="${PLUGIN_INSTALL_DIR:-${HOME}/.cursor/plugins/local/${PLUGIN_NAME}}"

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

main() {
	resolve_plugin_source

	echo "Installing Agent Plugin '${PLUGIN_NAME}' → ${TARGET_DIR}"
	copy_plugin_tree "${PLUGIN_SOURCE}" "${TARGET_DIR}"

	if [[ ! -f "${TARGET_DIR}/plugin.json" ]]; then
		echo "Error: install incomplete — missing ${TARGET_DIR}/plugin.json" >&2
		exit 1
	fi

	local version
	version="$(grep -o '"version": "[^"]*"' "${TARGET_DIR}/plugin.json" | head -1 | cut -d'"' -f4)"
	echo "Installed ${PLUGIN_NAME} (${version})."
	echo "Reload Cursor (Developer: Reload Window) and open Customize to confirm skills + optional MCP."
	echo
	echo "Skills-only across harnesses (no plugin MCP):"
	echo "  npx skills add ${REPO}"
}

main "$@"
