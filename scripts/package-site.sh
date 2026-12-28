#!/usr/bin/env bash
set -euo pipefail

tag=${1:-}
setup_binaries=${2:-setup-binaries}
ewiz=${EWIZ:-ewiz}
expected="v$(node -p "require('./package.json').version")"
if [[ "$tag" != "$expected" ]]; then
  printf 'Expected tag %s but received %s\n' "$expected" "$tag" >&2
  exit 1
fi

mkdir -p release
STARTWIZ_BINARIES=release npm run build
# Release archives link to the current report so they never freeze GitHub activity.
sed -i 's|href="./report/"|href="https://batchrouter.github.io/StartWiz/report/"|g' dist/index.html
archive="startwiz-$tag.tar.gz"
commit_time=$(git show -s --format=%ct HEAD)

tar --sort=name --mtime="@$commit_time" --owner=0 --group=0 --numeric-owner \
  --mode='u=rwX,go=rX' -C dist -cf - LICENSE index.html install.ps1 install.sh platform.js catalog.js sitemap.xml styles.css assets \
  | gzip -n > "release/$archive"
node scripts/package-ewz.mjs "$ewiz" "$setup_binaries" release
(cd release && sha256sum "$archive" install.ps1 install.sh startwiz-{linux,macos}-{x64,arm64} startwiz-linux-{x64,arm64}.AppImage{,.zsync} startwiz-windows-{x64,arm64}.exe StartWiz-Setup.ewz > SHA256SUMS)
