import { pathToFileURL } from 'node:url';
import { platforms, releaseCatalog, scriptFor } from '../src/products.mjs';
import { productUrls } from './render.mjs';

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
  const { name, version, checksums } = product;
  const response = await request(`https://api.github.com/repos/BatchRouter/${name}/releases/tags/${version}`, {
    signal: AbortSignal.timeout(15_000),
    headers: process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {},
  });
  if (!response.ok) throw new Error(`GitHub API returned HTTP ${response.status}`);

  const { assets, draft, prerelease } = await response.json();
  if (draft) throw new Error('Release is still a draft');
  if (prerelease !== Boolean(product.prerelease)) {
    throw new Error(product.prerelease ? 'Expected a pre-release' : 'Expected a stable release');
  }

  const releaseAssets = new Map(assets.map((asset) => [asset.name, asset]));
  const files = payloadFiles(product);
  const missingAssets = [...files, checksums].filter((file) => !releaseAssets.has(file));
  if (missingAssets.length) throw new Error(`Missing release assets: ${missingAssets.join(', ')}`);
  // AppImage update metadata is fetched by the updater.
  const unlisted = [...releaseAssets.keys()].filter((file) =>
    file !== checksums && !files.has(file) && !file.endsWith('.AppImage.zsync'));
  if (unlisted.length) throw new Error(`Unlisted release assets: ${unlisted.join(', ')}`);

  const manifest = await request(productUrls(product).asset(checksums), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!manifest.ok) throw new Error(`Checksum manifest returned HTTP ${manifest.status}`);
  const hashed = new Map(
    [...(await manifest.text()).matchAll(/^([a-f0-9]{64}) [ *](.+)\r?$/gim)]
      .map(([, digest, file]) => [file, `sha256:${digest.toLowerCase()}`]),
  );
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
