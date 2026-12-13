import { platforms, products, scriptFor } from '../src/products.mjs';
import { productUrls } from './render.mjs';

function payloadFiles(product) {
  const files = new Set();
  for (const platform of platforms) {
    const { primary, installers = [], portable } = product.downloads[platform.id];
    for (const [, filename] of [primary, ...installers, ...portable]) files.add(filename);
    const script = scriptFor(product, platform.id);
    if (script) files.add(script.file);
  }
  return files;
}

async function verify(product) {
  const { name, version, checksums } = product;
  const response = await fetch(`https://api.github.com/repos/BatchRouter/${name}/releases/tags/${version}`, {
    signal: AbortSignal.timeout(15_000),
    headers: process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {},
  });
  if (!response.ok) throw new Error(`GitHub API returned HTTP ${response.status}`);

  const { assets, draft } = await response.json();
  if (draft) throw new Error('Release is still a draft');

  const assetNames = new Set(assets.map(({ name }) => name));
  const files = payloadFiles(product);
  const missingAssets = [...files, checksums].filter((file) => !assetNames.has(file));
  if (missingAssets.length) throw new Error(`Missing release assets: ${missingAssets.join(', ')}`);

  const manifest = await fetch(productUrls(product).asset(checksums), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!manifest.ok) throw new Error(`Checksum manifest returned HTTP ${manifest.status}`);
  const hashed = new Set([...((await manifest.text()).matchAll(/^[a-f0-9]{64} [ *](.+)\r?$/gim))].map((match) => match[1]));
  const missingHashes = [...files].filter((file) => !hashed.has(file));
  if (missingHashes.length) throw new Error(`Missing SHA-256 entries: ${missingHashes.join(', ')}`);

  console.log(`${name} ${version}: ${files.size} download filenames and hashes verified`);
}

const results = await Promise.allSettled(products.map(verify));
for (const [index, result] of results.entries()) {
  if (result.status === 'rejected') {
    console.error(`${products[index].name} ${products[index].version}: ${result.reason.message}`);
    process.exitCode = 1;
  }
}
