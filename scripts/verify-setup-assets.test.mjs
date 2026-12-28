import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifySetupAssets } from './verify-setup-assets.mjs';
import { filenames } from './launchers.mjs';

const products = ['StartWiz', 'ZipWiz'];
const digest = '2'.repeat(64);
const files = [...products.map(name => name + '-Setup.ewz'), ...filenames, 'install.ps1', 'install.sh',
  'startwiz-linux-x64.AppImage', 'startwiz-linux-arm64.AppImage', 'startwiz-v1.0.0.tar.gz'];
const manifest = files.map(name => digest + '  ' + name + '\n').join('');
function fixture(text = manifest) {
  const assets = files.map(name => ({
    name,
    browser_download_url: 'https://github.com/BatchRouter/StartWiz/releases/download/v1.0.0/' + name,
    state: 'uploaded', size: 123, digest: 'sha256:' + digest,
  }));
  assets.push({ name: 'SHA256SUMS', digest: 'sha256:' + createHash('sha256').update(text).digest('hex') });
  return { tag_name: 'v1.0.0', assets };
}

test('Pages accepts a complete checksummed ExeWiz release', () => {
  verifySetupAssets(fixture(), products, Buffer.from(manifest));
});

test('Pages rejects partial uploads, wrong targets and bad manifests', () => {
  for (const change of [{ state: 'new' }, { size: 0 }, { browser_download_url: 'untrusted' }, { digest: 'old' }]) {
    const release = fixture();
    Object.assign(release.assets[1], change);
    assert.throws(() => verifySetupAssets(release, products, manifest), /ZipWiz-Setup/);
  }
  assert.throws(() => verifySetupAssets(fixture(), [...products, 'KeyWiz'], manifest), /KeyWiz-Setup/);
  for (const file of files) {
    const release = fixture();
    release.assets = release.assets.filter(({ name }) => name !== file);
    assert.throws(() => verifySetupAssets(release, products, manifest), { message: 'Missing or inconsistent StartWiz download ' + file });
  }
  assert.throws(() => verifySetupAssets(fixture(), products, manifest + '\n'), /digest/);
  assert.throws(() => verifySetupAssets(fixture(manifest + manifest), products, manifest + manifest), /duplicate/);
});
