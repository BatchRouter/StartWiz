import { createHash } from 'node:crypto';
import { filenames } from './launchers.mjs';

// Pages should only expose package buttons after the whole installer set is available.
export function verifySetupAssets(release, products, manifest) {
  const base = `https://github.com/BatchRouter/StartWiz/releases/download/${release.tag_name}/`;
  const assets = new Map(release.assets.map(asset => [asset.name, asset]));
  const expected = new Set(products.map(product => `${product}-Setup.ewz`));
  if (assets.size !== release.assets.length || expected.size !== products.length || !expected.size) {
    throw new Error('Empty installer set or duplicate release asset');
  }
  const digest = createHash('sha256').update(manifest).digest('hex');
  if (assets.get('SHA256SUMS')?.digest !== 'sha256:' + digest) {
    throw new Error('The published SHA256SUMS digest does not match GitHub');
  }
  const listed = new Map();
  for (const line of manifest.toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) [ *]([a-zA-Z0-9_.-]+)$/.exec(line);
    if (!match || listed.has(match[2])) throw new Error('Invalid or duplicate SHA256SUMS entry');
    listed.set(match[2], match[1]);
  }
  for (const file of [...filenames, 'install.ps1', 'install.sh', 'startwiz-linux-x64.AppImage',
    'startwiz-linux-arm64.AppImage', `startwiz-${release.tag_name}.tar.gz`]) {
    expected.add(file);
  }
  for (const name of expected) {
    const asset = assets.get(name);
    if (!asset || asset.browser_download_url !== base + name || asset.state !== 'uploaded'
        || !Number.isSafeInteger(asset.size) || asset.size <= 0 || !listed.has(name)
        || asset.digest !== 'sha256:' + listed.get(name)) {
      throw new Error('Missing or inconsistent StartWiz download ' + name);
    }
  }
}
