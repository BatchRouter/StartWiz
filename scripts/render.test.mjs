import { readdir, readFile } from 'node:fs/promises';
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
  assert.doesNotMatch(page, /<!-- (TOOL_PICKER|PLATFORM_PICKER|PRODUCTS|HASH_COMMANDS) -->/);
});

test('describes the complete crawlable catalog in the page schema', () => {
  const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'CollectionPage');
  assert.equal(schema.mainEntity['@type'], 'ItemList');
  assert.equal(schema.mainEntity.numberOfItems, products.length);
  assert.deepEqual(schema.mainEntity.itemListElement.map(({ position, item }) => ({
    position, name: item.name, url: item.url, version: item.softwareVersion,
  })), products.map((product, index) => ({
    position: index + 1,
    name: product.name,
    url: productUrls(product).site,
    version: product.version.slice(1),
  })));
  assert.ok(page.includes('href="#product-grep">Search file contents with GrepWiz</a>'));
  assert.ok(page.includes('href="#product-space">Find what uses disk space with SpaceWiz</a>'));
  assert.ok(page.includes('aria-controls="catalog-products"'));
  assert.equal((page.match(/data-search="/g) ?? []).length, products.length);
});

test('renders copy controls with fixed product, platform and command method values', () => {
  const entries = [...page.matchAll(/data-wiz-install-copy data-wiz-product="([^"]+)" data-wiz-os="([^"]+)" data-wiz-method="([^"]+)"/g)]
    .map(([, product, os, method]) => `${product}/${os}/${method}`);
  const expected = products.flatMap((product) => platforms.flatMap(({ id }) => {
    const script = scriptFor(product, id);
    const prefix = `${product.name.toLowerCase()}/${id}`;
    return [
      ...(script ? [`${prefix}/script`] : []),
      ...(script?.quickCommand ? [`${prefix}/quick-install`] : []),
      ...(id === 'windows' && product.scoop ? [`${prefix}/scoop`] : []),
    ];
  }));
  assert.deepEqual(entries.sort(), expected.sort());
});

for (const product of products) {
  test(`renders pinned installers, archives, scripts and SHA-256 link for ${product.name}`, () => {
    const { asset, source, manual, release, site } = productUrls(product);
    for (const { id } of platforms) {
      const { primary, installers = [], portable = [] } = product.downloads[id];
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

    for (const url of [source, release, site, manual, asset(product.checksums)]) {
      assert.ok(page.includes(`href="${url}"`));
    }
    for (const [label, url] of product.research ?? []) {
      assert.ok(page.includes(`href="${url}">${label}</a>`));
    }
    assert.doesNotMatch(page, /\/releases\/latest\/download/);
  });
}

test('links all six v0.1.0 releases and their positional installer commands', async () => {
  for (const name of ['DiskWiz', 'ApiWiz', 'GrepWiz', 'HashWiz', 'WatchWiz', 'BenchWiz']) {
    const product = products.find((entry) => entry.name === name);
    const lower = name.toLowerCase();
    const pin = `https://github.com/BatchRouter/${name}/releases/download/v0.1.0/`;
    const prefix = `${pin}${lower}-0.1.0-`;
    const card = page.match(new RegExp(`<article class="product ${product.id}"[\\s\\S]+?</article>`))?.[0];
    assert.ok(card);
    assert.ok(page.includes(`href="#product-${product.id}"`));
    for (const filename of [
      'x86_64-pc-windows-msvc.zip',
      'aarch64-apple-darwin.tar.gz',
      'x86_64-apple-darwin.tar.gz',
      'x86_64-unknown-linux-gnu.tar.gz',
    ]) {
      assert.ok(card.includes(`href="${prefix}${filename}"`), filename);
    }
    for (const filename of ['SHA256SUMS', 'install.ps1', 'install.sh']) {
      assert.ok(card.includes(`href="${pin}${filename}"`), filename);
    }
    assert.ok(card.includes('<code>powershell -NoProfile -ExecutionPolicy Bypass -File .\\install.ps1 v0.1.0</code>'));
    assert.ok(card.includes('<code>sh ./install.sh v0.1.0</code>'));
    assert.ok(card.includes(`href="https://batchrouter.github.io/DocWiz/${lower}/"`));
    const mark = await readFile(new URL(`../src/assets/${product.icon}`, import.meta.url), 'utf8');
    assert.match(mark, /<svg\b/);
  }
  assert.ok(page.includes('href="https://batchrouter.github.io/DocWiz/">Read the DocWiz manuals</a>'));
});

test('links the native Windows ZipWiz downloads and the Unix install command', () => {
  const product = products.find(({ name }) => name === 'ZipWiz');
  const { asset } = productUrls(product);
  assert.ok(page.includes(asset('zipwiz-windows-x64-setup.exe')));
  assert.ok(page.includes(asset('zipwiz-windows-arm64-cli.zip')));
  assert.ok(page.includes(asset('install.sh')));
  assert.ok(!page.includes(asset('install.ps1')));
  assert.ok(page.includes('installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; https://batchrouter.github.io/ZipWiz/install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh --version v0.3.3'));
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
    const pane = card.split(`class="platform-download ${platform}">`)[1].split('\n            </div>')[0];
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

test('links each checked-in Scoop pin from the matching product release', async () => {
  const bucket = new URL('../bucket/', import.meta.url);
  const listed = products.filter(({ scoop }) => scoop);
  assert.deepEqual(
    (await readdir(bucket)).filter((file) => file.endsWith('.json')).sort(),
    listed.map(({ scoop }) => `${scoop.package}.json`).sort(),
  );
  for (const product of listed) {
    const manifest = JSON.parse(await readFile(new URL(`${product.scoop.package}.json`, bucket), 'utf8'));
    assert.equal(manifest.version, product.version.slice(1));
    const { asset } = productUrls(product);
    const { primary, portable = [] } = product.downloads.windows;
    const archives = [primary, ...portable].map(([, filename]) => asset(filename));
    for (const { url, hash } of Object.values(manifest.architecture)) {
      assert.ok(archives.includes(url), url);
      assert.match(hash, /^[a-f0-9]{64}$/);
    }
  }
});
