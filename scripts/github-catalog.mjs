import { verifyRelease } from './verify-downloads.mjs';

// Wiz publishes vX.Y.Z on both channels. The release's prerelease flag
// determines which channel may serve it, even for an ordinary numeric tag.
function versionParts(tag) {
  if (typeof tag !== 'string' || !/^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(tag)) return null;
  const parts = tag.slice(1).split('.').map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

function compare(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// Keep the curated file layouts and installer flags. Only replace version
// components in filenames and links, never command templates or product copy.
function atRelease(product, tag) {
  const updated = structuredClone(product);
  updated.version = tag;
  if (updated.scoop) updated.scoop.version = product.version;
  const updateVersion = value => value.replaceAll(product.version.slice(1), tag.slice(1));
  for (const key of ['manual', 'unixInstallUrl']) {
    if (updated[key]) updated[key] = updateVersion(updated[key]);
  }
  const pairs = [...(updated.assets ?? []), ...(updated.additionalAssets ?? []), ...(updated.research ?? [])];
  for (const { primary, installers = [], portable = [] } of Object.values(updated.downloads ?? {})) {
    pairs.push(primary, ...installers, ...portable);
  }
  for (const pair of pairs) pair[1] = updateVersion(pair[1]);
  return updated;
}

function publicationTime(value) {
  // GitHub timestamps are UTC. Date.parse alone also accepts partial dates
  // and normalizes impossible dates such as February 30.
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value.slice(0, 19)) ? time : NaN;
}

function publicationDates(release, rows, asOf) {
  const published = publicationTime(release.published_at);
  if (!(published <= asOf)) return {};

  // Count every public version, including previews and versions below the
  // download floor. An undated older release makes the debut uncertain.
  let first = published;
  for (const row of rows) {
    if (row.draft !== false) continue;
    first = Math.min(first, publicationTime(row.published_at));
  }
  const dates = { publishedAt: new Date(published).toISOString() };
  if (Number.isFinite(first)) dates.firstPublishedAt = new Date(first).toISOString();
  return dates;
}

async function resolveProduct(product, { releasesByName, previousVersions, request, warn, asOf }) {
  const { name, version } = product;
  const previous = previousVersions.get(name) ?? version;
  const baseline = versionParts(version);
  const published = versionParts(previous);
  if (!baseline || !published) throw new Error(`Invalid version floor for ${name}`);
  const minimum = compare(published, baseline) > 0 ? published : baseline;
  // The archived installer can stay pinned to a preview while the public
  // directory follows full releases starting at a specific version.
  const firstStable = product.firstStable && versionParts(product.firstStable);
  if (product.firstStable && !firstStable) throw new Error(`Invalid first release for ${name}`);
  const rows = releasesByName.get(name) ?? [];
  const candidates = rows
    .filter(row => row.draft === false && row.published_at)
    .map(row => ({ row, parts: versionParts(row.tag_name) }))
    .filter(({ parts }) => parts && compare(parts, minimum) >= 0)
    .sort((a, b) => compare(b.parts, a.parts));
  for (const { row, parts } of candidates) {
    const stable = firstStable && compare(parts, firstStable) >= 0;
    if (row.prerelease !== (stable ? false : Boolean(product.prerelease))) continue;
    const candidate = atRelease(product, row.tag_name);
    if (stable) candidate.prerelease = false;
    try {
      await verifyRelease(candidate, row, request, { automatic: true });
      return { ...candidate, ...publicationDates(row, rows, asOf) };
    } catch (error) {
      warn(`${name} ${row.tag_name} skipped: ${error.message}`);
    }
  }
  // Aborting a Pages build leaves the previously published site in place.
  throw new Error(`No verified ${name} release at or above ${version} and ${previous}`);
}

/** Reuse the report's GitHub response for Pages and leave the installer catalog untouched. */
export async function resolveCatalog(catalog, {
  releasesByName, previousVersions = new Map(), request = fetch, warn = console.warn, asOf = Date.now(),
}) {
  const releases = releasesByName instanceof Map ? releasesByName : new Map(Object.entries(releasesByName));
  const versions = previousVersions instanceof Map ? previousVersions : new Map(Object.entries(previousVersions));
  const options = { releasesByName: releases, previousVersions: versions, request, warn, asOf };
  const resolved = [];
  for (let index = 0; index < catalog.length; index += 5) {
    const batch = catalog.slice(index, index + 5);
    resolved.push(...await Promise.all(batch.map(product => resolveProduct(product, options))));
  }
  return resolved;
}
