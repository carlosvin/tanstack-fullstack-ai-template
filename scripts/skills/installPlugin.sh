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

DEFAULT_REPO="carlosvin/tanstack-fullstack-ai-template"
DEFAULT_REF="main"

REPO_OVERRIDDEN=0
REF_OVERRIDDEN=0
if [[ -n "${PLUGIN_INSTALL_REPO:-}" ]]; then
	REPO_OVERRIDDEN=1
fi
if [[ -n "${PLUGIN_INSTALL_REF:-}" ]]; then
	REF_OVERRIDDEN=1
fi

REPO="${PLUGIN_INSTALL_REPO:-${DEFAULT_REPO}}"
REF="${PLUGIN_INSTALL_REF:-${DEFAULT_REF}}"
PLUGIN_NAME="tanstack-promptable-fullstack"
MARKETPLACE_NAME="tanstack-fullstack-marketplace"

FILTER_SET=0
WANT_CLAUDE=0
WANT_CODEX=0
WANT_COPILOT=0
WANT_CURSOR=0
WANT_OPENCODE=0
FORCE_CHECKOUT=0

LOCAL_PLUGIN_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
	SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
	REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
	LOCAL_PLUGIN_DIR="${REPO_ROOT}/plugin"
fi

STAGING_DIR=""
PLUGIN_SOURCE=""
SOURCE_RESOLVED=0
INSTALLED_COUNT=0
FAILED=0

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
  --from-checkout      Prefer local ./plugin directory when present
  -h, --help           Show this help

No-clone harness CLIs (prefer these when available):
  claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}
  codex plugin marketplace add ${REPO}
  codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}
  copilot plugin marketplace add ${REPO}
  copilot plugin install ${PLUGIN_NAME}@${MARKETPLACE_NAME}

VS Code (Copilot Chat):
  Chat: Open Customizations → Plugins / Browse → add marketplace ${REPO}

Local staging folders (when detected or selected):
  Cursor:   \${PLUGIN_INSTALL_DIR:-~/.cursor/plugins/local/${PLUGIN_NAME}}
  OpenCode: \${PLUGIN_INSTALL_AGENTS_DIR:-~/.agents/plugins/${PLUGIN_NAME}}  (needs @hamzaibili/opencode-agent-plugins or equivalent)
EOF
}

select_agent() {
	FILTER_SET=1
	case "$1" in
		claude | claude-code) WANT_CLAUDE=1 ;;
		codex) WANT_CODEX=1 ;;
		copilot) WANT_COPILOT=1 ;;
		cursor) WANT_CURSOR=1 ;;
		opencode | open-code) WANT_OPENCODE=1 ;;
		*)
			echo "Error: unknown agent '$1' (use claude-code, codex, copilot, cursor, or opencode)" >&2
			exit 1
			;;
	esac
}

parse_args() {
	while [[ $# -gt 0 ]]; do
		case "$1" in
			-a | --agent)
				[[ $# -ge 2 ]] || {
					echo "Error: $1 requires a value" >&2
					exit 1
				}
				select_agent "$2"
				shift 2
				;;
			--claude-only)
				select_agent "claude-code"
				shift
				;;
			--codex-only)
				select_agent "codex"
				shift
				;;
			--copilot-only)
				select_agent "copilot"
				shift
				;;
			--cursor-only)
				select_agent "cursor"
				shift
				;;
			--opencode-only)
				select_agent "opencode"
				shift
				;;
			--from-checkout)
				FORCE_CHECKOUT=1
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

require_home_for_default_targets() {
	if [[ -z "${HOME:-}" ]]; then
		echo "Error: HOME is not set; set HOME or PLUGIN_INSTALL_DIR / PLUGIN_INSTALL_AGENTS_DIR." >&2
		exit 1
	fi
}

get_cursor_target() {
	if [[ -n "${PLUGIN_INSTALL_DIR:-}" ]]; then
		printf '%s\n' "${PLUGIN_INSTALL_DIR}"
		return 0
	fi
	require_home_for_default_targets
	printf '%s\n' "${HOME}/.cursor/plugins/local/${PLUGIN_NAME}"
}

get_opencode_target() {
	if [[ -n "${PLUGIN_INSTALL_AGENTS_DIR:-}" ]]; then
		printf '%s\n' "${PLUGIN_INSTALL_AGENTS_DIR}"
		return 0
	fi
	require_home_for_default_targets
	printf '%s\n' "${HOME}/.agents/plugins/${PLUGIN_NAME}"
}

validate_stage_target() {
	local src="$1"
	local dest="$2"

	if [[ -z "${dest}" || "${dest}" == "/" ]]; then
		echo "Error: unsafe install target '${dest}'." >&2
		exit 1
	fi
	if [[ -n "${HOME:-}" && "${dest%/}" == "${HOME%/}" ]]; then
		echo "Error: install target cannot be HOME ('${dest}')." >&2
		exit 1
	fi
	if [[ -L "${dest}" ]]; then
		echo "Error: install target '${dest}' is a symlink; refusing to overwrite." >&2
		exit 1
	fi

	local base
	base="$(basename "${dest%/}")"
	if [[ "${base}" != "${PLUGIN_NAME}" ]]; then
		echo "Error: install target must end with '/${PLUGIN_NAME}' (got '${dest}')." >&2
		exit 1
	fi

	local src_real parent_dir parent_real dest_real
	src_real="$(cd "${src}" && pwd -P)"
	parent_dir="$(dirname "${dest%/}")"
	mkdir -p "${parent_dir}"
	parent_real="$(cd "${parent_dir}" && pwd -P)"
	dest_real="${parent_real}/${base}"

	if [[ "${dest_real}" == "${src_real}" || "${src_real}" == "${dest_real}/"* ]]; then
		echo "Error: install target '${dest}' overlaps plugin source '${src_real}'." >&2
		exit 1
	fi
}

copy_plugin_tree() {
	local src="$1"
	local dest="${2%/}"
	validate_stage_target "${src}" "${dest}"

	local parent_dir tmp_dest
	parent_dir="$(dirname "${dest}")"
	tmp_dest="$(mktemp -d "${parent_dir}/.${PLUGIN_NAME}.tmp.XXXXXX")"

	if have_cmd rsync; then
		rsync -a --exclude node_modules --exclude .DS_Store "${src}/" "${tmp_dest}/"
	else
		cp -R "${src}/." "${tmp_dest}/"
		rm -rf "${tmp_dest}/node_modules" "${tmp_dest}/.DS_Store"
	fi

	if [[ ! -f "${tmp_dest}/plugin.json" ]]; then
		rm -rf "${tmp_dest}"
		echo "Error: staged directory missing plugin.json" >&2
		exit 1
	fi

	rm -rf "${dest}"
	mv "${tmp_dest}" "${dest}"
}

resolve_git_remote_url() {
	case "${REPO}" in
		https://* | http://* | ssh://* | file://* | git@* | /*)
			printf '%s\n' "${REPO}"
			;;
		*)
			printf 'https://github.com/%s.git\n' "${REPO}"
			;;
	esac
}

resolve_plugin_source() {
	if [[ "${SOURCE_RESOLVED}" -eq 1 ]]; then
		return 0
	fi

	local can_use_local=0
	if [[ -n "${LOCAL_PLUGIN_DIR}" && -f "${LOCAL_PLUGIN_DIR}/plugin.json" ]]; then
		if [[ "${FORCE_CHECKOUT}" -eq 1 || ("${REPO_OVERRIDDEN}" -eq 0 && "${REF_OVERRIDDEN}" -eq 0) ]]; then
			can_use_local=1
		fi
	fi

	if [[ "${can_use_local}" -eq 1 ]]; then
		PLUGIN_SOURCE="${LOCAL_PLUGIN_DIR}"
		SOURCE_RESOLVED=1
		return 0
	fi

	if ! have_cmd git; then
		echo "Error: git is required to fetch ${REPO}@${REF}." >&2
		exit 1
	fi

	local remote_url
	remote_url="$(resolve_git_remote_url)"

	STAGING_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tanstack-plugin-install.XXXXXX")"
	echo "Fetching ${REPO}@${REF} (sparse: plugin/)..." >&2
	git clone --depth 1 --filter=blob:none --sparse "${remote_url}" "${STAGING_DIR}/repo" >&2
	git -C "${STAGING_DIR}/repo" sparse-checkout set plugin >&2
	git -C "${STAGING_DIR}/repo" fetch --depth 1 origin "${REF}" >&2
	git -C "${STAGING_DIR}/repo" checkout --detach FETCH_HEAD >&2

	if [[ ! -f "${STAGING_DIR}/repo/plugin/plugin.json" ]]; then
		echo "Error: plugin/plugin.json missing after sparse clone of ${REPO}@${REF}." >&2
		exit 1
	fi

	PLUGIN_SOURCE="${STAGING_DIR}/repo/plugin"
	SOURCE_RESOLVED=1
}

read_plugin_version() {
	local plugin_json="$1"
	if have_cmd node; then
		node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));process.stdout.write(d.version||'unknown')" "${plugin_json}"
		return 0
	fi
	local v
	v="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "${plugin_json}" | sed -n '1p')"
	printf '%s' "${v:-unknown}"
}

reject_custom_ref_for_cli() {
	local harness="$1"
	if [[ "${REF_OVERRIDDEN}" -eq 1 && "${REF}" != "${DEFAULT_REF}" ]]; then
		echo "Error: ${harness} marketplace CLI does not support PLUGIN_INSTALL_REF='${REF}' (only default branch '${DEFAULT_REF}')." >&2
		return 1
	fi
	return 0
}

install_claude() {
	local explicit="$1"
	if ! have_cmd claude; then
		if [[ "${explicit}" -eq 1 ]]; then
			echo "Error: claude CLI not found on PATH." >&2
			FAILED=1
		else
			echo "Skipping Claude Code (claude CLI not on PATH)."
		fi
		return 0
	fi
	if ! reject_custom_ref_for_cli "claude"; then
		FAILED=1
		return 0
	fi
	echo "Installing via Claude Code plugin CLI..."
	if claude plugin install "${PLUGIN_NAME}" --marketplace "${REPO}"; then
		INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
	else
		echo "Error: Claude Code plugin install failed." >&2
		FAILED=1
	fi
}

install_codex() {
	local explicit="$1"
	if ! have_cmd codex; then
		if [[ "${explicit}" -eq 1 ]]; then
			echo "Error: codex CLI not found on PATH." >&2
			FAILED=1
		else
			echo "Skipping Codex (codex CLI not on PATH)."
		fi
		return 0
	fi
	if ! reject_custom_ref_for_cli "codex"; then
		FAILED=1
		return 0
	fi
	echo "Installing via Codex plugin CLI..."
	if codex plugin marketplace add "${REPO}" && codex plugin add "${PLUGIN_NAME}@${MARKETPLACE_NAME}"; then
		INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
	else
		echo "Error: Codex plugin install failed." >&2
		FAILED=1
	fi
}

install_copilot() {
	local explicit="$1"
	if ! have_cmd copilot; then
		if [[ "${explicit}" -eq 1 ]]; then
			echo "Error: copilot CLI not found on PATH." >&2
			FAILED=1
		else
			echo "Skipping Copilot CLI (copilot not on PATH). VS Code: Chat: Open Customizations → Plugins → add marketplace ${REPO}."
		fi
		return 0
	fi
	if ! reject_custom_ref_for_cli "copilot"; then
		FAILED=1
		return 0
	fi
	echo "Installing via Copilot CLI..."
	if copilot plugin marketplace add "${REPO}" && copilot plugin install "${PLUGIN_NAME}@${MARKETPLACE_NAME}"; then
		INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
	else
		echo "Error: Copilot plugin install failed." >&2
		FAILED=1
	fi
}

stage_local_plugin() {
	local dest="$1"
	local label="$2"
	resolve_plugin_source
	echo "Staging ${label} Agent Plugin '${PLUGIN_NAME}' → ${dest}"
	copy_plugin_tree "${PLUGIN_SOURCE}" "${dest}"
	local version
	version="$(read_plugin_version "${dest}/plugin.json")"
	echo "Staged ${label} plugin ${PLUGIN_NAME} (${version})."
	INSTALLED_COUNT=$((INSTALLED_COUNT + 1))
}

cursor_detected() {
	[[ -n "${PLUGIN_INSTALL_DIR:-}" ]] && return 0
	have_cmd cursor && return 0
	[[ -n "${HOME:-}" && -d "${HOME}/.cursor" ]] && return 0
	return 1
}

opencode_detected() {
	[[ -n "${PLUGIN_INSTALL_AGENTS_DIR:-}" ]] && return 0
	have_cmd opencode && return 0
	[[ -n "${HOME:-}" && (-d "${HOME}/.config/opencode" || -d "${HOME}/.agents") ]] && return 0
	return 1
}

install_cursor_local() {
	local explicit="$1"
	if [[ "${explicit}" -ne 1 ]] && ! cursor_detected; then
		echo "Skipping Cursor local staging (~/.cursor not found; pass --cursor-only to force)."
		return 0
	fi
	local target
	target="$(get_cursor_target)"
	stage_local_plugin "${target}" "Cursor local"
	echo "Reload Cursor (Developer: Reload Window), or import marketplace ${REPO} in Customize → Plugins."
}

install_opencode_local() {
	local explicit="$1"
	if [[ "${explicit}" -ne 1 ]] && ! opencode_detected; then
		echo "Skipping OpenCode local staging (opencode not detected; pass --opencode-only to force)."
		return 0
	fi
	local target
	target="$(get_opencode_target)"
	stage_local_plugin "${target}" "OpenCode (~/.agents/plugins)"
	echo "Note: stock OpenCode does not auto-load Agent Plugins marketplaces. Next step:"
	echo "  1) Load ~/.agents/plugins via a community client (e.g. @hamzaibili/opencode-agent-plugins), or"
	echo "  2) Skills-only fallback: npx skills add ${REPO} -a opencode -y"
}

main() {
	parse_args "$@"

	if [[ "${FILTER_SET}" -eq 1 ]]; then
		[[ "${WANT_CLAUDE}" -eq 1 ]] && install_claude 1
		[[ "${WANT_CODEX}" -eq 1 ]] && install_codex 1
		[[ "${WANT_COPILOT}" -eq 1 ]] && install_copilot 1
		[[ "${WANT_CURSOR}" -eq 1 ]] && install_cursor_local 1
		[[ "${WANT_OPENCODE}" -eq 1 ]] && install_opencode_local 1
	else
		install_claude 0
		install_codex 0
		install_copilot 0
		install_cursor_local 0
		install_opencode_local 0
	fi

	if [[ "${FAILED}" -ne 0 ]]; then
		exit 1
	fi

	if [[ "${INSTALLED_COUNT}" -eq 0 ]]; then
		echo "Error: no supported harness CLI or local directory detected; pass --claude-only, --codex-only, --copilot-only, --cursor-only, or --opencode-only." >&2
		exit 1
	fi

	echo
	echo "Full plugin install paths (no clone):"
	echo "  Claude Code: claude plugin install ${PLUGIN_NAME} --marketplace ${REPO}"
	echo "  Codex:       codex plugin marketplace add ${REPO} && codex plugin add ${PLUGIN_NAME}@${MARKETPLACE_NAME}"
	echo "  Copilot CLI: copilot plugin marketplace add ${REPO} && copilot plugin install ${PLUGIN_NAME}@${MARKETPLACE_NAME}"
	echo "  VS Code:     Chat: Open Customizations → Plugins / Browse → add marketplace ${REPO}"
	echo "  Cursor:      Customize → add marketplace ${REPO} → install ${PLUGIN_NAME}"
	echo "  OpenCode:    stage ~/.agents/plugins (--opencode-only) + community plugin client, or skills-only via npx skills"
}

main "$@"
