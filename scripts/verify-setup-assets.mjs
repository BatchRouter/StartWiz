import { createHash } from 'node:crypto';

// Pages should only expose package buttons after the whole installer set is available.
export function verifySetupAssets(release, products, manifest) {
  const base = `https://github.com/BatchRouter/StartWiz/releases/download/${release.tag_name}/`;
  const assets = new Map(release.assets.map(asset => [asset.name, asset]));
  if (assets.size !== release.assets.length || new Set(products).size !== products.length
      || !products.includes('StartWiz')) {
    throw new Error('Missing StartWiz setup or duplicate release asset');
  }
  const expected = new Set([
    ...products.map(product => `${product}-Setup.ewz`),
    ...products.filter(product => product !== 'StartWiz').map(product => `${product}.ewz`),
  ]);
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
  for (const name of expected) {
    const asset = assets.get(name);
    if (!asset || asset.browser_download_url !== base + name || asset.state !== 'uploaded'
        || !Number.isSafeInteger(asset.size) || asset.size <= 0 || !listed.has(name)
        || asset.digest !== 'sha256:' + listed.get(name)) {
      throw new Error('Missing or inconsistent ExeWiz package ' + name);
    }
  }
}
