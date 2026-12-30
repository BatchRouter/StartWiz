import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { platforms, releaseCatalog, scriptFor } from '../src/products.mjs';
import { releaseFeed } from './release-feed.mjs';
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
    const { row, manifest } = fixture(product, 'v10.11.12', product.firstStable ? { prerelease: false } : {});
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
    if (product.scoop) assert.equal(product.scoop.version, original.scoop.version);
    assert.ok(!JSON.stringify({ ...product, scoop: undefined }).includes(original.version.slice(1)));
    if (!product.downloads) continue;
    for (const { id } of platforms) {
      const script = scriptFor(product, id);
      if (script) assert.match(script.command, / v10\.11\.12$/);
      if (script?.quickCommand) assert.ok(!script.quickCommand.includes(original.version));
    }
  }
});

test('FileWiz and ShellWiz switch channels without promoting later previews or rolling back', async () => {
  for (const [name, tag] of [['FileWiz', 'v0.3.0'], ['ShellWiz', 'v0.1.19']]) {
    const product = byName(name);
    const pinned = fixture(product, product.version);
    const stable = fixture(product, tag, { prerelease: false });
    const newerPreview = fixture(product, 'v1.0.0', { prerelease: true });
    const resolve = (rows, previous = product.version) => resolveCatalog([product], {
      releasesByName: { [name]: rows },
      previousVersions: { [name]: previous },
      request: url => new Response(url.includes('/' + tag + '/') ? stable.manifest : pinned.manifest),
    });
    const [before] = await resolve([newerPreview.row, pinned.row]);
    assert.equal(before.version, product.version);
    assert.equal(before.prerelease, true);
    const [after] = await resolve([newerPreview.row, stable.row, pinned.row]);
    assert.equal(after.version, tag);
    assert.equal(after.prerelease, false);
    assert.equal(after.scoop.version, product.scoop.version);
    await assert.rejects(resolve([pinned.row, newerPreview.row], tag), /No verified/);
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

test('publication history includes older public previews on other channels and ignores drafts', async () => {
  const product = byName('BuildWiz');
  const selected = fixture(product, 'v2.0.0', { published_at: '2026-12-27T14:00:00Z' });
  const preview = { draft: false, prerelease: true, tag_name: 'alpha', published_at: '2025-03-19T13:00:00Z' };
  const draft = { draft: true, published_at: '2024-01-19T09:00:00Z' };
  const options = {
    asOf: Date.parse('2026-12-28T00:00:00Z'),
    previousVersions: { BuildWiz: 'v2.0.0' },
    request: () => new Response(selected.manifest),
  };
  const resolve = async rows => (await resolveCatalog([product], {
    ...options, releasesByName: { BuildWiz: rows },
  }))[0];
  const first = await resolve([draft, selected.row]);
  assert.equal(first.publishedAt, '2026-12-27T14:00:00.000Z');
  assert.equal(first.firstPublishedAt, first.publishedAt);
  const later = await resolve([selected.row, draft, preview]);
  assert.equal(later.publishedAt, first.publishedAt);
  assert.equal(later.firstPublishedAt, '2025-03-19T13:00:00.000Z');
  for (const published_at of ['2026-02-30T00:00:00Z', 'bad', '2026-12-29T00:00:00Z']) {
    const dated = await resolve([{ ...selected.row, published_at }]);
    assert.equal(dated.publishedAt, undefined);
    assert.equal(dated.firstPublishedAt, undefined);
  }
  const unknown = await resolve([selected.row, { ...preview, published_at: 'unknown' }]);
  assert.equal(unknown.firstPublishedAt, undefined);
  assert.equal(unknown.publishedAt, first.publishedAt);
});

test('partial uploads, bad checksums and inconsistent metadata fall back to a verified release', async () => {
  const product = byName('BuildWiz');
  const trusted = fixture(product, 'v2.0.0', { published_at: '2026-10-12T10:30:45Z' });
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
      asOf: Date.parse('2026-12-28T12:00:00Z'),
      request: url => new Response(url.includes('/v2.0.1/') ? next.manifest : trusted.manifest),
      warn: message => warnings.push(message),
    });
    assert.equal(result.version, 'v2.0.0');
    assert.equal(result.publishedAt, '2026-10-12T10:30:45.000Z');
    assert.equal(result.firstPublishedAt, result.publishedAt);
    const feed = releaseFeed([result], '2026-12-28T12:00:00Z');
    assert.ok(feed.includes('<id>https://github.com/BatchRouter/BuildWiz/releases/tag/v2.0.0</id>'));
    assert.doesNotMatch(feed, /v2\.0\.1/);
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
  for (const name of ['ExeWiz', 'MailWiz', 'StoreWiz']) {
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
      await assert.rejects(resolveCatalog([product], options), new RegExp('No verified ' + name));
    }
  }
});
