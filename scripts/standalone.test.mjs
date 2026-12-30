import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standalone } from './standalone.mjs';

test('the offline download is self-contained and keeps untrusted PR text inert', async () => {
  const input = { title: '</script><img src=x onerror=alert(1)> $& <!--' };
  const page = await standalone(input);
  const json = page.match(/<script id="snapshot" type="application\/json">(.*?)<\/script>/);
  assert.ok(json && !page.includes('<img src=x'));
  assert.deepEqual(JSON.parse(json[1]), input);
  assert.ok(page.includes('data:font/woff2;base64,'));
  assert.ok(page.includes('data:image/svg+xml;base64,'));
  assert.ok(page.includes('Online report</a>'));
  assert.ok(!page.includes('href="./') && !page.includes('src="./'));
  assert.ok(!page.includes('rel="stylesheet"') && !page.includes('<script defer'));
  assert.ok(page.includes('https://batchrouter.github.io/StartWiz/report/data.json'));
});

test('the offline snapshot points to the canonical report, comparison guide and app downloads', async () => {
  const page = await standalone({});
  const report = 'https://batchrouter.github.io/StartWiz/report/';
  assert.ok(page.includes(`rel="canonical" href="${report}"`));
  assert.ok(page.includes(`property="og:url" content="${report}"`));
  assert.ok(page.includes('name="twitter:image:alt"'));
  assert.ok(page.includes('href="https://batchrouter.github.io/DocWiz/startwiz/#release-status"'));
  assert.ok(page.includes('href="https://batchrouter.github.io/StartWiz/#downloads"'));
});
