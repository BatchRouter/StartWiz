#!/usr/bin/env bash
set -euo pipefail

tag=${1:-}
expected="v$(node -p "require('./package.json').version")"
if [[ "$tag" != "$expected" ]]; then
  printf 'Expected tag %s but received %s\n' "$expected" "$tag" >&2
  exit 1
fi

npm run build
mkdir -p release
archive="startwiz-$tag.tar.gz"
commit_time=$(git show -s --format=%ct HEAD)

tar --sort=name --mtime="@$commit_time" --owner=0 --group=0 --numeric-owner \
  --mode='u=rwX,go=rX' -C dist -cf - LICENSE index.html platform.js catalog.js sitemap.xml styles.css assets \
  | gzip -n > "release/$archive"
(cd release && sha256sum "$archive" > SHA256SUMS)
