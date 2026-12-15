// Static Pages deploys only launchers from a complete, published release.
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { filenames, renderLaunchers } from './launchers.mjs';
import { setupProducts } from './package-ewz.mjs';
import { verifySetupAssets } from './verify-setup-assets.mjs';

const version = JSON.parse(await readFile('package.json', 'utf8')).version;
const tag = 'v' + version;
const release = JSON.parse(execFileSync('gh', ['api', 'repos/BatchRouter/StartWiz/releases/tags/' + tag], { encoding: 'utf8' }));
if (release.tag_name !== tag || release.draft || release.prerelease || !release.immutable) {
  throw new Error('The StartWiz release must be published and immutable.');
}
const hashes = new Map(release.assets.map(a => [a.name, a.digest?.replace(/^sha256:/, '')]));
const checksums = await fetch(`https://github.com/BatchRouter/StartWiz/releases/download/${tag}/SHA256SUMS`, {
  signal: AbortSignal.timeout(30_000),
});
if (!checksums.ok) throw new Error(`StartWiz checksums returned HTTP ${checksums.status}`);
verifySetupAssets(release, await setupProducts(), Buffer.from(await checksums.arrayBuffer()));
const scripts = await renderLaunchers(hashes, version);
for (const name of filenames) {
  if (!hashes.has(name)) throw new Error('Missing binary ' + name);
}
for (const [file, body] of Object.entries(scripts)) {
  if (createHash('sha256').update(body).digest('hex') !== hashes.get(file)) {
    throw new Error(file + ' differs from the published release. Publish a new version first.');
  }
  await writeFile('dist/' + file, body);
}
