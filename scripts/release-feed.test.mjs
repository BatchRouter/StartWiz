import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { releaseCatalog } from '../src/products.mjs';
import { releaseFeed } from './release-feed.mjs';
import { renderPage } from './render.mjs';
import { onlineReport, standalone } from './standalone.mjs';

const url = 'https://batchrouter.github.io/StartWiz/releases.atom';
const asOf = '2026-12-30T10:00:00Z';
const stable = { name: 'DocWiz', version: 'v1.0.0', summary: 'Manuals', publishedAt: '2026-12-29T10:00:00Z' };
const preview = { name: 'MailWiz', version: 'v2.0.0', summary: 'Mail', publishedAt: '2026-12-30T09:00:00Z', prerelease: true };

test('Atom updates track publications, independent of build time, stars and ordering', () => {
  const tie = { ...stable, name: 'ApiWiz' };
  const xml = releaseFeed([stable, preview, tie], asOf);
  assert.equal(xml, releaseFeed([tie, { ...stable, stars: 17 }, preview], '2027-01-01T10:00:00Z'));
  assert.ok(xml.includes('<feed xmlns="http://www.w3.org/2005/Atom"'));
  assert.ok(xml.includes(`<id>${url}</id>`));
  assert.ok(xml.includes(`<link rel="self" type="application/atom+xml" href="${url}"/>`));
  assert.ok(xml.includes('<author><name>BatchRouter</name>'));
  const [header, ...items] = xml.split('<entry>');
  assert.ok(header.includes('<updated>2026-12-30T09:00:00.000Z</updated>'));
  assert.equal(items.length, 3);
  assert.ok(items[0].includes('<title>MailWiz v2.0.0 (preview)</title>'));
  assert.ok(items[2].includes('<title>DocWiz v1.0.0</title>'));
  for (const [index, product] of [preview, tie, stable].entries()) {
    const link = `https://github.com/BatchRouter/${product.name}/releases/tag/${product.version}`;
    const stamp = new Date(product.publishedAt).toISOString();
    assert.ok(items[index].includes(`<id>${link}</id>`));
    assert.ok(items[index].includes(`rel="alternate" type="text/html" href="${link}"`));
    assert.ok(items[index].includes(`<published>${stamp}</published>`));
    assert.ok(items[index].includes(`<updated>${stamp}</updated>`));
  }
});

test('feed skips undated and future releases and cannot invent an update for offline pins', () => {
  for (const publishedAt of [null, '2026-02-29T10:00:00Z', '2026', '2026-12-30T10:00:01Z', asOf + '</updated>']) {
    assert.equal(releaseFeed([stable, { ...preview, publishedAt }], asOf), releaseFeed([stable], asOf));
  }
  assert.throws(() => releaseFeed(releaseCatalog, asOf), /No dated releases/);
  assert.throws(() => releaseFeed([stable], 'invalid'), /No dated releases/);
});

test('only known products and safe tags link out and summaries remain XML text', () => {
  const xml = releaseFeed([{
    ...stable, summary: 'Read <docs> & "tips" 📚', body: '![tracker](https://example.com/)',
    html_url: 'https://example.com/?token=secret', token: 'secret',
  }], asOf);
  assert.ok(xml.includes('<summary type="text">Read &lt;docs&gt; &amp; &quot;tips&quot; 📚</summary>'));
  assert.doesNotMatch(xml, /example\.com|secret|tracker/);
  for (const change of [{ name: 'OtherWiz' }, { name: '../' }, { version: 'v1.0.0?token=secret' }, { summary: '\0' }, { summary: '\ud800' }]) {
    assert.throws(() => releaseFeed([{ ...stable, ...change }], asOf), /Invalid/);
  }
  assert.throws(() => releaseFeed([stable, stable], asOf), /duplicate/);
});

test('the directory and reports advertise the public feed and describe the canonical report', async () => {
  const home = renderPage(await readFile(new URL('../src/index.html', import.meta.url), 'utf8'));
  const discovery = `<link rel="alternate" type="application/atom+xml" href="${url}"`;
  assert.ok(home.split('</head>')[0].includes(discovery));
  assert.ok(home.includes(`<a href="${url}" type="application/atom+xml">Release feed</a>`));
  for (const page of [await onlineReport(), await standalone({})]) {
    const head = page.split('</head>')[0];
    assert.ok(head.includes(discovery));
    const schema = JSON.parse(head.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
    assert.equal(schema['@type'], 'WebPage');
    assert.equal(schema.name, 'Wiz report');
    assert.equal(schema.url, 'https://batchrouter.github.io/StartWiz/report/');
    assert.ok(head.includes(`<meta name="description" content="${schema.description}">`));
    assert.equal(schema.publisher.name, 'BatchRouter');
    assert.equal(schema.isPartOf.url, 'https://batchrouter.github.io/StartWiz/');
  }
});
