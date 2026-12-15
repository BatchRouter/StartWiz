import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { filenames, renderLaunchers } from './launchers.mjs';

const version = JSON.parse(await readFile(new URL('../package.json', import.meta.url))).version;
test('the website, Rust binary and installer scripts share a version', async () => {
  const cargo = await readFile(new URL('../terminal/Cargo.toml', import.meta.url), 'utf8');
  assert.equal(cargo.match(/^version = "([^"]+)"/m)[1], version);
  await renderLaunchers(null, version);
  await assert.rejects(renderLaunchers(null, '0.0.0'), /release URL/);
});

test('each launcher pins exactly its platform binaries and rejects an incomplete build', async () => {
  const hashes = new Map(filenames.map((f, i) => [f, String(i + 1).repeat(64)]));
  const sources = await renderLaunchers(hashes, version);
  for (const [file, body] of Object.entries(sources)) {
    assert.ok(body.includes(`Downloading StartWiz ${version}`));
    assert.doesNotMatch(body, /@[a-z]+-(?:x64|arm64)@/);
    for (const [name, hash] of hashes) {
      assert.equal(body.includes(hash), name.endsWith('.exe') === file.endsWith('ps1'));
    }
  }
  for (const name of filenames) {
    const copy = new Map(hashes);
    copy.delete(name);
    await assert.rejects(renderLaunchers(copy, version), /Missing SHA-256/);
    copy.set(name, 'bad');
    await assert.rejects(renderLaunchers(copy, version), /Missing SHA-256/);
  }
});
