#!/bin/bash
# Explicitly select a successful release build. Never install the remote binary.
set -euo pipefail
cd "$(dirname "$0")/../.."
repo=FardinHaque70/Vesktop
id=${1:?Pass a successful macOS voice menu workflow run ID}
[[ "$id" =~ ^[0-9]+$ ]]
sha=$(gh api "repos/$repo/actions/runs/$id" --jq '
    select(.conclusion == "success" and .path == ".github/workflows/voice-menu.yml"
      and .head_branch == "codex/patched-release" and (.event == "schedule" or .event == "workflow_dispatch"))
    | .head_sha')
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "No matching successful run" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
name=$(gh api "repos/$repo/actions/runs/$id/artifacts" --jq '.artifacts[] | select(.expired == false) | .name')
[[ "$name" =~ ^voice-menu-v[0-9]+[.][0-9]+[.][0-9]+-$sha$ ]] || { echo "Missing or ambiguous build artifact" >&2; exit 1; }
gh run download "$id" -R "$repo" --name "$name" --dir "$work"
[[ $(head -1 "$work/revisions") == "$sha" ]]
mkdir "$work/src"
tar -xzf "$work/source.tar.gz" -C "$work/src"
"$work/src/scripts/mac/build.sh"
read -r -p "Quit Vesktop, then type install to replace it with run $id: " answer
[[ "$answer" == install ]] || exit 1
python3 scripts/mac/install.py "$work/src/dist/mac-arm64/vesktop.app"
