#!/usr/bin/env bash
# Exercise the real pinned downloads in a disposable GitHub runner.
set -euo pipefail
[[ "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(uname -sm)" == "Linux x86_64" ]]
picker=$(realpath "${1:?Pass the StartWiz terminal picker}")
home=$(mktemp -d)
trap 'rm -rf -- "$home"' EXIT
export HOME="$home" XDG_DATA_HOME="$home/data" XDG_CONFIG_HOME="$home/config"
export XDG_CACHE_HOME="$home/cache" XDG_STATE_HOME="$home/state"
mkdir "$home/tmp"
export TMPDIR="$home/tmp"
"$picker" --dry-run TermWiz FileWiz KeyWiz
if "$picker" --dry-run ShellWiz; then
    echo "ShellWiz requires manual desktop setup on Linux." >&2
    exit 1
fi

# Read actual menu numbers before confirming, so a reordered catalog cannot
# accidentally install a different product. An empty answer cancels the menu.
printf '\n' | script -qec "\"$picker\" --plain" /dev/null > "$home/menu"
selection=()
products=(TermWiz FileWiz KeyWiz)
for name in "${products[@]}"; do
    number=$(awk -v name="$name" '$2 == name && $1 ~ /^[0-9]+\.$/ { print int($1) }' "$home/menu")
    [[ "$number" =~ ^[1-9][0-9]*$ ]]
    selection+=("$number")
done
printf '%s\ny\n' "${selection[*]}" | script -qec "\"$picker\" --plain" /dev/null
for name in "${products[@]}"; do
    tag=$(python3 -c 'import json,sys; print(json.load(open("terminal/catalog-pins.json"))[sys.argv[1]]["version"])' "$name")
    command=${name,,}
    actual=$("$home/.local/bin/$command" --version)
    [[ "$actual" == "$command ${tag#v}" ]]
    test -s "$XDG_DATA_HOME/applications/com.batchrouter.$name.desktop"
    echo "Verified $actual and its desktop launcher"
done
