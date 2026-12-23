#!/usr/bin/env bash
# Build and check the StartWiz AppImage: the setup window plus the terminal picker.
#   bash packaging/build.sh <picker> <setup> <version> <x64|arm64> <output>
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
install -m 755 "$1" "$stage/startwiz"
install -m 755 "$2" "$stage/startwiz-setup"
install -m 644 "$root/LICENSE" "$stage/"
cp -r "$root/desktop/notices" "$stage/notices"
bash "$root/packaging/appimage.sh" "$stage" "$root/packaging/com.batchrouter.StartWiz.desktop" \
    "$root/src/assets/startwiz-mark.png" startwiz-setup "$4" "$3" StartWiz "$5"
bash "$root/packaging/test-appimage.sh" "$5" startwiz "startwiz $3" '^StartWiz Setup$'
