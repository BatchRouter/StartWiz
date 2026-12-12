import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { platforms, products, scriptFor } from '../src/products.mjs';
import { productUrls, renderPage } from './render.mjs';

const template = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
const page = renderPage(template);
const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');

test('exposes the native platform controls and all product/platform combinations', () => {
  assert.equal((page.match(/type="radio" name="platform"/g) ?? []).length, platforms.length);
  assert.equal((page.match(/value="[^"]+" checked>/g) ?? []).length, 1);
  for (const { id } of platforms) {
    assert.ok(page.includes(`id="platform-${id}"`));
    assert.ok(css.includes(`#platform-${id}:checked`));
    assert.equal(page.split(`class="platform-download ${id}"`).length - 1, products.length);
  }
  assert.doesNotMatch(page, /<!-- (PLATFORM_PICKER|PRODUCTS|HASH_COMMANDS) -->/);
});

for (const product of products) {
  test(`renders pinned installers, archives, scripts and SHA-256 link for ${product.name}`, () => {
    const { asset, source, release, site } = productUrls(product);
    for (const { id } of platforms) {
      const { primary, installers = [], portable } = product.downloads[id];
      const script = scriptFor(product, id);
      assert.ok(page.includes(`class="primary" href="${asset(primary[1])}"`));
      for (const [, file] of [...installers, ...portable]) {
        assert.ok(page.includes(`href="${asset(file)}"`));
      }
      if (script) {
        assert.ok(page.includes(`href="${asset(script.file)}"`));
        assert.ok(page.includes(`${id === 'windows' ? '-Version' : '--version'} ${product.version}</code>`));
      }
    }

    for (const url of [source, release, site, asset(product.checksums)]) {
      assert.ok(page.includes(`href="${url}"`));
    }
    assert.doesNotMatch(page, /\/releases\/latest\/download/);
  });
}

test('links the native Windows ZipWiz setup and CLI ZIP without a PowerShell bootstrap', () => {
  const product = products.find(({ name }) => name === 'ZipWiz');
  const { asset } = productUrls(product);
  assert.ok(page.includes(asset('zipwiz-windows-x64-setup.exe')));
  assert.ok(page.includes(asset('zipwiz-windows-arm64-cli.zip')));
  assert.ok(page.includes(asset('install.sh')));
  assert.ok(!page.includes(asset('install.ps1')));
});
