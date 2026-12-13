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
        assert.ok(page.includes(script.requirements));
      }
      if (id === 'windows' && product.scoop) {
        assert.ok(page.includes(`scoop install https://raw.githubusercontent.com/BatchRouter/StartWiz/main/bucket/${product.scoop.package}.json</code>`));
        assert.ok(page.includes(`Requires ${product.scoop.architecture} and <a href="https://scoop.sh/">Scoop</a>`));
      }
    }

    for (const url of [source, release, site, asset(product.checksums)]) {
      assert.ok(page.includes(`href="${url}"`));
    }
    for (const [label, url] of product.research ?? []) {
      assert.ok(page.includes(`href="${url}">${label}</a>`));
    }
    assert.doesNotMatch(page, /\/releases\/latest\/download/);
  });
}

test('links the native Windows ZipWiz downloads and the Unix install command', () => {
  const product = products.find(({ name }) => name === 'ZipWiz');
  const { asset } = productUrls(product);
  assert.ok(page.includes(asset('zipwiz-windows-x64-setup.exe')));
  assert.ok(page.includes(asset('zipwiz-windows-arm64-cli.zip')));
  assert.ok(page.includes(asset('install.sh')));
  assert.ok(!page.includes(asset('install.ps1')));
  assert.ok(page.includes('installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; https://batchrouter.github.io/ZipWiz/install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh --version v0.1.0'));
  assert.ok(page.includes('https://batchrouter.github.io/ZipWiz/#installer-verification'));
});
