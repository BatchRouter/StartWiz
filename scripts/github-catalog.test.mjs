import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { platforms, releaseCatalog, scriptFor } from '../src/products.mjs';
import { resolveCatalog } from './github-catalog.mjs';

const byName = name => releaseCatalog.find(product => product.name === name);
const digest = '2'.repeat(64);
const digestOf = text => 'sha256:' + createHash('sha256').update(text).digest('hex');

function fixture(product, tag, change = {}) {
  const files = new Set();
  for (const [, file] of product.assets ?? product.additionalAssets ?? []) files.add(file);
  if (product.downloads) {
    for (const { id } of platforms) {
      const { primary, installers = [], portable = [] } = product.downloads[id];
      for (const [, file] of [primary, ...installers, ...portable]) files.add(file);
      const script = scriptFor(product, id);
      if (script) files.add(script.file);
    }
  }
  const filenames = Array.from(files, file => file.replace(product.version.slice(1), tag.slice(1)));
  const url = `https://github.com/BatchRouter/${product.name}/releases/download/${tag}/`;
  const manifest = filenames.map(file => digest + '  ' + file + '\n').join('');
  const assets = [...filenames, product.checksums].map(name => ({
    name, state: 'uploaded', size: 20, browser_download_url: url + name,
    digest: name === product.checksums ? digestOf(manifest) : 'sha256:' + digest,
  }));
  return {
    manifest,
    row: {
      tag_name: tag, draft: false, immutable: true, published_at: '2026-12-28T00:00:00Z',
      prerelease: Boolean(product.prerelease), assets, ...change,
    },
  };
}

test('all catalog layouts advance together without changing native pins, options, or Scoop packages', async () => {
  const before = structuredClone(releaseCatalog);
  const releasesByName = new Map();
  const manifests = new Map();
  for (const product of releaseCatalog) {
    const { row, manifest } = fixture(product, 'v10.11.12');
    releasesByName.set(product.name, [row]);
    manifests.set(row.assets.at(-1).browser_download_url, manifest);
  }
  const updated = await resolveCatalog(releaseCatalog, {
    releasesByName,
    request(url, options) {
      assert.equal(options.headers?.Authorization, undefined);
      return new Response(manifests.get(url));
    },
  });
  assert.deepEqual(releaseCatalog, before);
  for (const [index, product] of updated.entries()) {
    const original = before[index];
    assert.equal(product.name, original.name);
    assert.equal(product.version, 'v10.11.12');
    if (product.scoop) assert.equal(product.scoop.version, original.version);
    assert.ok(!JSON.stringify({ ...product, scoop: undefined }).includes(original.version.slice(1)));
    if (!product.downloads) continue;
    for (const { id } of platforms) {
      const script = scriptFor(product, id);
      if (script) assert.match(script.command, / v10\.11\.12$/);
      if (script?.quickCommand) assert.ok(!script.quickCommand.includes(original.version));
    }
  }
});

test('numeric tag ordering and the existing GitHub channel determine the newest eligible release', async () => {
  for (const name of ['BuildWiz', 'LoginWiz']) {
    const product = byName(name);
    const selected = fixture(product, 'v2.10.0');
    const [result] = await resolveCatalog([product], {
      releasesByName: { [name]: [
        fixture(product, 'v2.9.9').row, selected.row,
        fixture(product, 'v5.0.0', { draft: true }).row,
        fixture(product, 'v4.0.0', { prerelease: !product.prerelease }).row,
        fixture(product, 'v3.0.0', { published_at: null }).row,
        fixture(product, 'v3.0.0/../../script').row,
      ] },
      request(url) {
        assert.equal(url, selected.row.assets.at(-1).browser_download_url);
        return new Response(selected.manifest);
      },
    });
    assert.equal(result.version, 'v2.10.0');
  }
});

test('partial uploads, bad checksums and inconsistent metadata fall back to a verified release', async () => {
  const product = byName('BuildWiz');
  const trusted = fixture(product, 'v2.0.0');
  for (const damage of [
    ({ row }) => row.assets.shift(),
    ({ row }) => { row.assets[0].digest = null; },
    ({ row }) => { row.assets[0].state = 'new'; },
    ({ row }) => { row.assets[0].browser_download_url = 'https://example.com/archive'; },
    ({ row }) => { row.assets[0].digest = 'sha256:' + '3'.repeat(64); },
    candidate => { candidate.manifest += 'changed'; },
    candidate => {
      candidate.manifest += candidate.manifest;
      candidate.row.assets.at(-1).digest = digestOf(candidate.manifest);
    },
  ]) {
    const next = fixture(product, 'v2.0.1');
    damage(next);
    const warnings = [];
    const [result] = await resolveCatalog([product], {
      releasesByName: { BuildWiz: [next.row, trusted.row] },
      request: url => new Response(url.includes('/v2.0.1/') ? next.manifest : trusted.manifest),
      warn: message => warnings.push(message),
    });
    assert.equal(result.version, 'v2.0.0');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /BuildWiz v2\.0\.1 skipped/);
  }
});

test('missing verified releases never roll back the source or a previously published version', async () => {
  const product = byName('BuildWiz');
  const pin = fixture(product, product.version);
  const options = { request: () => new Response(pin.manifest), releasesByName: { BuildWiz: [pin.row] } };
  await assert.rejects(resolveCatalog([product], {
    ...options, previousVersions: new Map([['BuildWiz', 'v3.0.0']]),
  }), /No verified BuildWiz/);
  await assert.rejects(resolveCatalog([product], {
    ...options, releasesByName: { BuildWiz: [fixture(product, 'v0.0.1').row] },
  }), /No verified BuildWiz/);
  await assert.rejects(resolveCatalog([product], {
    ...options, request: () => new Response('', { status: 503 }), warn() {},
  }), /No verified BuildWiz/);
});

test('only repositories with reviewed exceptions allow mutable releases, with digest checks', async () => {
  for (const name of ['ExeWiz', 'StoreWiz']) {
    const product = byName(name);
    const next = fixture(product, 'v1.0.0', { immutable: false });
    const options = {
      releasesByName: { [name]: [next.row] },
      request: () => new Response(next.manifest),
      warn() {},
    };
    if (name === 'StoreWiz') {
      await assert.rejects(resolveCatalog([product], options), /No verified StoreWiz/);
    } else {
      assert.equal((await resolveCatalog([product], options))[0].version, 'v1.0.0');
      next.row.assets[0].digest = null;
      await assert.rejects(resolveCatalog([product], options), /No verified ExeWiz/);
    }
  }
});
