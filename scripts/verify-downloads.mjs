import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { platforms, releaseCatalog, scriptFor } from '../src/products.mjs';
import { productUrls } from './render.mjs';

// These repositories publish mutable releases. Their asset metadata and
// checksum manifests must still agree at each refresh.
const mutableReleases = new Set(['BuildWiz', 'ContextWiz', 'ExeWiz', 'TaskWiz', 'TermWiz']);

function payloadFiles(product) {
  if (product.assets) return new Set(product.assets.map(([, filename]) => filename));
  const files = new Set((product.additionalAssets ?? []).map(([, filename]) => filename));
  for (const platform of platforms) {
    const { primary, installers = [], portable = [] } = product.downloads[platform.id];
    for (const [, filename] of [primary, ...installers, ...portable]) files.add(filename);
    const script = scriptFor(product, platform.id);
    if (script) files.add(script.file);
  }
  return files;
}

export async function verify(product, request = fetch) {
  const { name, version } = product;
  const response = await request(`https://api.github.com/repos/BatchRouter/${name}/releases/tags/${version}`, {
    signal: AbortSignal.timeout(15_000),
    redirect: 'error',
    headers: process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {},
  });
  if (!response.ok) throw new Error(`GitHub API returned HTTP ${response.status}`);
  return verifyRelease(product, await response.json(), request);
}

// The web directory advances only after checking GitHub's uploaded asset
// metadata. The source catalog audit also catches newly added files.
export async function verifyRelease(product, release, request, { automatic = false } = {}) {
  const { checksums } = product;
  const { assets, draft, prerelease } = release;
  if (draft) throw new Error('Release is still a draft');
  if (prerelease !== Boolean(product.prerelease)) {
    throw new Error(product.prerelease ? 'Expected a pre-release' : 'Expected a stable release');
  }

  const releaseAssets = new Map(assets.map((asset) => [asset.name, asset]));
  if (releaseAssets.size !== assets.length) throw new Error('Duplicate GitHub release assets');
  const files = payloadFiles(product);
  const missingAssets = [...files, checksums].filter((file) => !releaseAssets.has(file));
  if (missingAssets.length) throw new Error(`Missing release assets: ${missingAssets.join(', ')}`);
  // AppImage update metadata is fetched by the updater. Extra new formats
  // can appear on GitHub ahead of support in the curated catalog.
  if (!automatic) {
    const unlisted = [...releaseAssets.keys()].filter((file) =>
      file !== checksums && !files.has(file) && !file.endsWith('.AppImage.zsync'));
    if (unlisted.length) throw new Error(`Unlisted release assets: ${unlisted.join(', ')}`);
  }

  const { asset } = productUrls(product);
  if (automatic) {
    if (release.tag_name !== product.version || draft !== false || !release.published_at) {
      throw new Error('Expected a published release for this tag');
    }
    // The developer preview is mutable. Its downloads still need a complete
    // checksum manifest and matching GitHub digests on every refresh.
    const mailPreview = product.name === 'MailWiz' && product.prerelease === true && release.prerelease === true;
    if (release.immutable !== true && !mutableReleases.has(product.name) && !mailPreview) {
      throw new Error('Expected an immutable release');
    }
    for (const file of [...files, checksums]) {
      const entry = releaseAssets.get(file);
      if (entry.state !== 'uploaded' || !Number.isSafeInteger(entry.size) || entry.size <= 0
          || entry.browser_download_url !== asset(file) || !/^sha256:[a-f0-9]{64}$/.test(entry.digest)) {
        throw new Error(`Incomplete or inconsistent release asset: ${file}`);
      }
    }
  }
  const manifest = await request(asset(checksums), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!manifest.ok) throw new Error(`Checksum manifest returned HTTP ${manifest.status}`);
  const body = automatic ? Buffer.from(await manifest.arrayBuffer()) : await manifest.text();
  if (automatic && 'sha256:' + createHash('sha256').update(body).digest('hex') !== releaseAssets.get(checksums).digest) {
    throw new Error('Checksum manifest digest disagrees with GitHub');
  }
  const hashed = new Map();
  for (const [, digest, file] of body.toString().matchAll(/^([a-f0-9]{64}) [ *](.+)\r?$/gim)) {
    if (hashed.has(file)) throw new Error(`Duplicate SHA-256 entry: ${file}`);
    hashed.set(file, `sha256:${digest.toLowerCase()}`);
  }
  const missingHashes = [...files].filter((file) => !hashed.has(file));
  if (missingHashes.length) throw new Error(`Missing SHA-256 entries: ${missingHashes.join(', ')}`);
  const mismatches = [...files].filter((file) => {
    const digest = releaseAssets.get(file).digest;
    return digest && digest !== hashed.get(file);
  });
  if (mismatches.length) throw new Error(`Release and manifest digests disagree: ${mismatches.join(', ')}`);

  return files.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = await Promise.allSettled(releaseCatalog.map((product) => verify(product)));
  for (const [index, result] of results.entries()) {
    const { name, version } = releaseCatalog[index];
    if (result.status === 'fulfilled') {
      console.log(`${name} ${version}: ${result.value} download filenames and hashes verified`);
    } else {
      console.error(`${name} ${version}: ${result.reason.message}`);
      process.exitCode = 1;
    }
  }
}
