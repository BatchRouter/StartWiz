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
        assert.ok(page.includes(`<code>${script.command}</code>`));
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
  assert.ok(page.includes('installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; https://batchrouter.github.io/ZipWiz/install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh --version v0.3.0'));
});

test('links the exact McpWiz archives, install commands, and client setup in its product card', () => {
  const card = page.match(/<article class="product mcp"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  const release = 'https://github.com/BatchRouter/McpWiz/releases/download/v0.1.1/';
  const archives = {
    windows: [
      'mcpwiz-0.1.1-x86_64-pc-windows-msvc.zip',
      'mcpwiz-0.1.1-aarch64-pc-windows-msvc.zip',
    ],
    macos: [
      'mcpwiz-0.1.1-aarch64-apple-darwin.tar.gz',
      'mcpwiz-0.1.1-x86_64-apple-darwin.tar.gz',
    ],
    linux: [
      'mcpwiz-0.1.1-x86_64-unknown-linux-gnu.tar.gz',
      'mcpwiz-0.1.1-aarch64-unknown-linux-gnu.tar.gz',
    ],
  };

  assert.ok(card.includes('src="./assets/mcpwiz.png" alt=""'));
  assert.ok(card.includes('href="https://batchrouter.github.io/McpWiz/#connect"'));
  assert.ok(card.includes(`href="${release}SHA256SUMS"`));
  for (const [platform, [primary, alternate]] of Object.entries(archives)) {
    const pane = card.split(`class="platform-download ${platform}">`)[1].split('</div>')[0];
    assert.ok(pane.includes(`class="primary" href="${release}${primary}"`));
    assert.ok(pane.includes(`href="${release}${alternate}"`));
    if (platform === 'windows') {
      assert.ok(pane.includes('<code>scoop install https://raw.githubusercontent.com/BatchRouter/StartWiz/main/bucket/mcpwiz.json</code>'));
      assert.ok(pane.includes('Windows x64 or ARM64'));
      assert.doesNotMatch(pane, /install\.(ps1|sh)/);
    } else {
      assert.ok(pane.includes(`href="${release}install.sh"`));
      assert.ok(pane.includes('<code>sh ./install.sh v0.1.1</code>'));
      assert.ok(pane.includes(`installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; ${release}install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh v0.1.1`));
      assert.doesNotMatch(pane, /scoop install/);
    }
  }
});

test('pins McpWiz Scoop to both catalog ZIPs with a single console shim', async () => {
  const manifest = JSON.parse(await readFile(new URL('../bucket/mcpwiz.json', import.meta.url), 'utf8'));
  const product = products.find(({ name }) => name === 'McpWiz');
  const { primary, portable } = product.downloads.windows;
  const { asset, site } = productUrls(product);

  assert.deepEqual(Object.keys(manifest).sort(), ['architecture', 'bin', 'description', 'homepage', 'license', 'version']);
  assert.equal(manifest.version, product.version.slice(1));
  assert.equal(manifest.homepage, site);
  assert.equal(manifest.license, 'Apache-2.0');
  assert.deepEqual(manifest.bin, ['mcpwiz.exe']);
  assert.deepEqual(Object.keys(manifest.architecture).sort(), ['64bit', 'arm64']);
  for (const [architecture, [, filename]] of [['64bit', primary], ['arm64', portable[0]]]) {
    const pin = manifest.architecture[architecture];
    assert.deepEqual(Object.keys(pin).sort(), ['hash', 'url']);
    assert.equal(pin.url, asset(filename));
    assert.match(pin.hash, /^[a-f0-9]{64}$/);
  }
});
