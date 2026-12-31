import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { archivedProducts, developerResources, platforms, products, releaseCatalog, scriptFor, windowsPreviews } from '../src/products.mjs';
import { productUrls, renderMissing, renderPage } from './render.mjs';
import { verify } from './verify-downloads.mjs';

const template = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
const page = renderPage(template);
const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');

test('offers StoreWiz as the installer and keeps only an archive link to old pickers', () => {
  const intro = page.slice(page.indexOf('<h1 id="intro-title">'), page.indexOf('<section class="shell downloads"'));
  const { asset } = productUrls(products.find(p => p.id === 'store'));
  assert.ok(intro.includes('Download StoreWiz'));
  const installers = intro.split('class="store-downloads">')[1].split('</details>')[0];
  assert.ok(installers.includes(`href="${asset('SHA256SUMS')}">StoreWiz SHA-256 manifest`));
  assert.match(intro, /<summary>More options<\/summary>[\s\S]*StoreWiz sets up[\s\S]*Installer SHA-256[\s\S]*Install from the terminal/);
  assert.ok(intro.includes('Windows, macOS and Linux, on x64 and ARM64'));
  for (const file of ['StoreWiz-Setup.ewz', 'SHA256SUMS', 'install.ps1', 'install.sh',
    'storewiz-windows-x64-setup.exe', 'storewiz-windows-arm64-setup.exe',
    'storewiz-macos-universal.dmg', 'storewiz-linux-x64.deb', 'storewiz-linux-arm64.AppImage']) {
    assert.ok(intro.includes(`href="${asset(file)}"`), file);
  }
  assert.ok(intro.includes(`irm ${asset('install.ps1')} | iex`));
  assert.ok(intro.includes(`curl -fsSL ${asset('install.sh')} | sh`));
  assert.match(intro, /href="https:\/\/github\.com\/BatchRouter\/StoreWiz#terminal-picker">[^<]*PowerShell/);
  assert.match(intro, /Linux and macOS.*PATH.*storewiz --terminal.*storewiz --list/);
  assert.match(intro, /href="#downloads">Browse apps/);
  assert.doesNotMatch(page, /StartWiz-Setup|StartWiz\/install\.|<!-- STORE_/);
  assert.match(page, /StartWiz\/releases">Archived downloads/);
});

test('offers descriptive file workflows and package choices without relying on search scripts', () => {
  const paths = ['searchwiz/#quick-start', 'grepwiz/#context', 'spacewiz/#quick-start',
    'hashwiz/#duplicate-files', 'copywiz/#quick-start', 'zipwiz/#extract-members'];
  const choices = page.split('id="compare">')[1].split('</details>')[0];
  for (const path of paths) {
    assert.ok(choices.includes(`href="https://batchrouter.github.io/DocWiz/${path}"`), path);
  }
  for (const product of releaseCatalog) {
    const card = page.split(`<article class="product ${product.id}"`)[1].split('</article>')[0];
    assert.ok(card.includes('Downloads and checksums'), product.name);
    if (product.id !== 'loginwiz') assert.ok(card.includes(`>${product.name} guide</a>`));
    const search = card.split('data-search="')[1].split('"')[0];
    if (product.downloads) assert.match(search, /windows mac macos linux$/);
    if (product.processors) assert.match(search, /windows linux$/);
  }
});

test('sends each tool to its own release', () => {
  for (const product of [...products, ...windowsPreviews]) {
    const card = page.match(new RegExp(`<article class="product ${product.id}"[\\s\\S]+?</article>`))?.[0];
    assert.ok(card);
    const releases = productUrls(product).release;
    const button = card.indexOf(`href="${releases}"`);
    const native = card.indexOf(product.assets ? 'class="artifact-downloads"' : 'class="platform-download windows"');
    assert.ok(native > button && button >= 0, product.name);
    assert.ok(card.includes(`aria-label="Download ${product.name} from its GitHub releases"`));
    assert.ok(card.includes(`>Download ${product.name}</a>`));
    const ewz = productUrls(product).asset(`${product.name}-Setup.ewz`);
    assert.ok(card.includes(`href="${ewz}"`), product.name);
    if (product.processors) {
      const processors = product.name === 'ShellWiz' ? 'x64' : 'x64 or ARM64';
      assert.ok(card.includes(`Windows 11 on ${processors}, or Linux x64.`), product.name);
    }
  }
});

test('exposes the native platform controls and all product/platform combinations', () => {
  assert.equal(css.split('{').length, css.split('}').length, 'Unbalanced stylesheet blocks');
  assert.equal((page.match(/type="radio" name="platform"/g) ?? []).length, platforms.length);
  assert.equal((page.match(/value="[^"]+" checked>/g) ?? []).length, 1);
  for (const { id } of platforms) {
    assert.ok(page.includes(`id="platform-${id}"`));
    assert.ok(css.includes(`#platform-${id}:checked) .platform-label.${id}`));
    assert.equal(page.split(`class="platform-download ${id}"`).length - 1, products.length);
  }
  assert.doesNotMatch(page, /<!-- (UNIVERSAL_INSTALLER|INSTALLER_SHA256|TOOL_PICKER|PLATFORM_PICKER|PRODUCTS|WINDOWS_PREVIEWS|DEVELOPER_RESOURCES|HASH_COMMANDS) -->/);
});

const directoryGroups = {
  find: ['search', 'grep', 'watch'],
  protect: ['copy', 'zip', 'hash', 'sort', 'contextwiz'],
  storage: ['space', 'disk', 'boot', 'task', 'bench'],
  integrate: ['term', 'api', 'mcp', 'note', 'mail'],
  'install-tools': ['store', 'exe'],
  'windows-previews': windowsPreviews.map(({ id }) => id),
  'developer-resources': developerResources.map(({ id }) => id),
};

test('links every task to its group and shows each release once with or without JavaScript', () => {
  assert.match(page, /<details id="category-picker">\s*<summary>Categories<\/summary>\s*<nav class="tool-picker"/);
  assert.doesNotMatch(page, /class="package-help"/);
  const nav = page.match(/<nav class="tool-picker"[^>]*>([\s\S]+?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id), Object.keys(directoryGroups));
  const groups = [...page.matchAll(/<section class="catalog-group" aria-labelledby="([^"]+)">([\s\S]+?)<\/section>/g)];
  assert.deepEqual(groups.map(([, id]) => id), Object.keys(directoryGroups));
  for (const [, id, section] of groups) {
    assert.ok(section.includes(`<h2 id="${id}" tabindex="-1">`));
    assert.deepEqual([...section.matchAll(/<article class="product ([^"]+)"/g)].map(([, tool]) => tool), directoryGroups[id]);
  }
  const cards = [...page.matchAll(/<article class="product ([^"]+)"[\s\S]+?<\/article>/g)];
  assert.deepEqual(cards.map(([, id]) => id).sort(), releaseCatalog.map(({ id }) => id).sort());
  for (const [card, id] of cards) {
    const product = releaseCatalog.find((entry) => entry.id === id);
    const [visible, options] = card.split('<details class="product-options">');
    assert.ok(visible.includes(`id="product-${id}" tabindex="-1"><a href="${productUrls(product).site}">${product.name}</a>`), id);
    assert.ok(visible.includes('class="primary"'), id);
    assert.ok(visible.includes('class="guide"'), id);
    assert.ok(options.includes(productUrls(product).asset(product.checksums)), id);
    assert.ok(options.includes(productUrls(product).source), id);
    if (product.downloads) {
      assert.ok(visible.includes(`href="${product.walkthrough ?? `https://batchrouter.github.io/DocWiz/${product.name.toLowerCase()}/`}"`));
      for (const { id } of platforms) assert.ok(options.includes(`class="platform-label ${id}"`));
    }
  }
});

test('describes the complete crawlable catalog in the page schema', () => {
  const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'CollectionPage');
  assert.equal(schema.mainEntity['@type'], 'ItemList');
  assert.equal(schema.mainEntity.numberOfItems, releaseCatalog.length);
  const productById = new Map(releaseCatalog.map((product) => [product.id, product]));
  const displayed = Object.values(directoryGroups).flat().map((id) => productById.get(id));
  assert.deepEqual(schema.mainEntity.itemListElement.map(({ position, item }) => ({
    position, name: item.name, url: item.url, version: item.softwareVersion,
  })), displayed.map((product, index) => ({
    position: index + 1,
    name: product.name,
    url: productUrls(product).site,
    version: product.version.slice(1),
  })));
  assert.ok(page.includes('href="#product-grep">Search file contents with GrepWiz</a>'));
  assert.ok(page.includes('href="#product-space">Find what uses disk space with SpaceWiz</a>'));
  assert.ok(page.includes('aria-controls="catalog-products catalog-previews catalog-resources"'));
  assert.equal((page.match(/data-search="/g) ?? []).length, releaseCatalog.length);
  for (const { item } of schema.mainEntity.itemListElement.slice(products.length, products.length + windowsPreviews.length)) {
    assert.deepEqual(item.operatingSystem, item.name === 'ShellWiz' ? ['Windows 11 x64', 'Linux x64'] : ['Windows 11 x64', 'Windows 11 ARM64', 'Linux x64']);
  }
  for (const { item } of schema.mainEntity.itemListElement.slice(-developerResources.length)) {
    assert.equal(item['@type'], ['CoreWiz', 'BuildWiz'].includes(item.name) ? 'SoftwareSourceCode'
      : item.name === 'LoginWiz' ? 'SoftwareApplication' : 'WebApplication');
    assert.deepEqual(item.operatingSystem, item.name === 'LoginWiz' ? ['Windows x64', 'Linux x64'] : undefined);
  }
});

test('links the independent Windows preview releases and developer downloads in separate groups', () => {
  const previews = page.match(/<section class="catalog-group" aria-labelledby="windows-previews">[\s\S]+?<\/section>/)?.[0];
  const resources = page.match(/<section class="catalog-group" aria-labelledby="developer-resources">[\s\S]+?<\/section>/)?.[0];
  assert.ok(previews && resources);
  assert.match(resources, /Wiz Sunset icons and product marks/);
  assert.match(previews, /Windows 11 and Linux desktop apps/);
  assert.ok(page.includes('The ShellWiz .ewz opens a Windows 11 x64 preview.'));
  assert.ok(page.includes('Windows 11 x64 preview for ExeWiz'));
  const expectedVersions = { ShellWiz: 'v0.1.18', FileWiz: 'v0.2.2', KeyWiz: 'v0.2.2' };
  assert.equal((previews.match(/<p class="version">Pre-release /g) ?? []).length, Object.keys(expectedVersions).length);
  for (const [name, version] of Object.entries(expectedVersions)) {
    const card = previews.match(new RegExp(`<article class="product ${name.toLowerCase()}"[\\s\\S]+?<\\/article>`))?.[0];
    assert.ok(card);
    const repo = `https://github.com/BatchRouter/${name}`;
    assert.ok(card.includes(`<p class="version">Pre-release <a href="${repo}/releases/tag/${version}">${version}</a></p>`), name);
    for (const url of [
      `${repo}/releases/download/${version}/${name}-windows-x64.zip`,
      `${repo}/releases/download/${version}/${name.toLowerCase()}-linux-x64.deb`,
      `${repo}/releases/download/${version}/${name.toLowerCase()}-linux-x64.rpm`,
      `${repo}/releases/download/${version}/${name === 'ShellWiz' ? 'shellwiz-linux-x64.pkg.tar.zst' : name + '-linux-x64.tar.gz'}`,
      `${repo}/releases/download/${version}/SHA256SUMS`,
      `${repo}/releases/tag/${version}`,
      `https://batchrouter.github.io/${name}/`,
    ]) assert.ok(card.includes(`href="${url}"`), url);
    assert.doesNotMatch(card, /platform-download/i);
    for (const script of ['install.ps1', 'install.sh']) {
      assert.equal(card.includes(`href="${repo}/releases/download/${version}/${script}"`), name !== 'ShellWiz');
    }
    assert.ok(card.includes(`/bucket/${name.toLowerCase()}.json</code>`), name);
  }
  const designWiz = 'https://github.com/BatchRouter/DesignWiz/releases';
  for (const url of [
    'https://batchrouter.github.io/DesignWiz/#wiz-sunset',
    `${designWiz}/tag/v0.9.2`,
    `${designWiz}/download/v0.9.2/Wiz-Sunset-0.9.2.zip`,
    `${designWiz}/download/v0.9.2/DesignWiz-gallery-0.9.2.zip`,
    `${designWiz}/download/v0.9.2/batchrouter-designwiz-0.9.2.tgz`,
    `${designWiz}/download/v0.9.2/DesignWiz-Setup.ewz`,
    `${designWiz}/download/v0.9.2/SHA256SUMS`,
  ]) assert.ok(resources.includes(`href="${url}"`), url);
  const buildWiz = developerResources.find(({ name }) => name === 'BuildWiz');
  const buildUrls = productUrls(buildWiz);
  const buildCard = resources.match(/<article class="product buildwiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(buildCard);
  for (const url of [buildUrls.site, buildUrls.release, buildUrls.asset(buildWiz.checksums),
    buildUrls.asset(`BuildWiz-${buildWiz.version.slice(1)}.zip`)]) assert.ok(buildCard.includes(`href="${url}"`), url);
  assert.doesNotMatch(buildCard, /scoop install|StartWiz-Setup|platform-download/);
  const docWiz = developerResources.find(({ name }) => name === 'DocWiz');
  const docUrls = productUrls(docWiz);
  const card = resources.match(/<article class="product docwiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  for (const url of [docUrls.site, docUrls.release, docUrls.asset(docWiz.checksums),
    docUrls.asset(`docwiz-${docWiz.version}.zip`)]) assert.ok(card.includes(`href="${url}"`), url);
  for (const [, file] of docWiz.assets) {
    assert.ok(card.includes(`href="${docUrls.asset(file)}"`), file);
  }
  assert.doesNotMatch(card, /scoop install|platform-download/);
});

test('catalog filtering keeps the live count and hides groups without matches', async () => {
  const script = await readFile(new URL('../src/catalog.js', import.meta.url), 'utf8');
  const cards = ['SpaceWiz disk space', 'FileWiz file manager', 'DesignWiz design gallery']
    .map((search) => ({ dataset: { search }, hidden: false }));
  const groups = cards.slice(1).map((card) => ({ querySelector: () => !card.hidden }));
  let filter;
  let openLink;
  const field = { value: '', addEventListener: (_, listener) => { filter = listener; } };
  const status = {};
  const document = {
    querySelector: () => ({}),
    querySelectorAll: (selector) => selector === '.catalog-group' ? groups : selector.includes('data-search') ? cards : [],
    getElementById: (id) => ({
      'tool-query': field,
      'catalog-status': status,
      'developer-resources': { closest: () => groups[1].hidden ? groups[1] : null },
      main: { addEventListener: (_, listener) => { openLink = listener; } },
    })[id],
  };

  runInNewContext(script, { document, navigator: {} });
  field.value = 'file manager';
  filter();
  assert.deepEqual(cards.map(({ hidden }) => hidden), [true, false, true]);
  assert.deepEqual(groups.map(({ hidden }) => hidden), [false, true]);
  assert.equal(status.textContent, '1 tool found.');

  openLink({ target: { closest: () => ({ hash: '#developer-resources' }) } });
  assert.equal(field.value, '');
  assert.ok(cards.every(({ hidden }) => !hidden));
  assert.equal(status.textContent, '');
});

test('verifies preview and developer downloads against their release checksums', async () => {
  const digest = '2'.repeat(64);
  const fixture = (product, { prerelease = product.prerelease, omitHash, extraAsset } = {}) => {
    const filenames = product.assets.map(([, filename]) => filename);
    const urls = productUrls(product);
    return async (url) => {
      if (url === `https://api.github.com/repos/BatchRouter/${product.name}/releases/tags/${product.version}`) {
        return Response.json({
          draft: false,
          prerelease,
          assets: [...filenames, product.checksums, ...(extraAsset ? [extraAsset] : [])].map((name) => ({ name, digest: `sha256:${digest}` })),
        });
      }
      assert.equal(url, urls.asset(product.checksums));
      return new Response(filenames.filter((filename) => filename !== omitHash).map((filename) => `${digest}  ${filename}\n`).join(''));
    };
  };
  for (const preview of windowsPreviews) {
    assert.equal(await verify(preview, fixture(preview)), preview.assets.length);
  }
  const [preview] = windowsPreviews;
  await assert.rejects(verify(preview, fixture(preview, { extraAsset: 'new-setup.exe' })), /Unlisted release assets: new-setup\.exe/);
  assert.equal(await verify(preview, fixture(preview, { extraAsset: 'test.AppImage.zsync' })), preview.assets.length);
  await assert.rejects(verify(preview, fixture(preview, { prerelease: false })), /Expected a pre-release/);
  const designWiz = developerResources.find(({ name }) => name === 'DesignWiz');
  assert.equal(await verify(designWiz, fixture(designWiz)), 4);
  const loginWiz = developerResources.find(({ name }) => name === 'LoginWiz');
  assert.equal(await verify(loginWiz, fixture(loginWiz)), loginWiz.assets.length);
  await assert.rejects(verify(loginWiz, fixture(loginWiz, { prerelease: false })), /Expected a pre-release/);
  const docWiz = developerResources.find(({ name }) => name === 'DocWiz');
  assert.equal(await verify(docWiz, fixture(docWiz)), docWiz.assets.length);
  await assert.rejects(verify(docWiz, fixture(docWiz, { prerelease: true })), /Expected a stable release/);
  const omitHash = 'batchrouter-designwiz-0.9.2.tgz';
  await assert.rejects(verify(designWiz, fixture(designWiz, { omitHash })), { message: 'Missing SHA-256 entries: ' + omitHash });
});

test('renders copy controls with fixed product, platform and command method values', () => {
  const entries = [...page.matchAll(/data-wiz-install-copy data-wiz-product="([^"]+)" data-wiz-os="([^"]+)" data-wiz-method="([^"]+)"/g)]
    .map(([, product, os, method]) => `${product}/${os}/${method}`);
  const previewScoop = windowsPreviews.filter(({ scoop }) => scoop)
    .map(({ name }) => `${name.toLowerCase()}/windows/scoop`);
  const expected = products.flatMap((product) => platforms.flatMap(({ id }) => {
    const script = scriptFor(product, id);
    const prefix = `${product.name.toLowerCase()}/${id}`;
    return [
      ...(script ? [`${prefix}/script`] : []),
      ...(script?.quickCommand ? [`${prefix}/quick-install`] : []),
      ...(id === 'windows' && product.scoop ? [`${prefix}/scoop`] : []),
    ];
  }));
  assert.deepEqual(entries.sort(), [...expected, ...previewScoop].sort());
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

test('links the seven versioned archives and their positional installer commands', async () => {
  for (const name of ['DiskWiz', 'ApiWiz', 'GrepWiz', 'HashWiz', 'WatchWiz', 'BenchWiz', 'TaskWiz']) {
    const product = products.find((entry) => entry.name === name);
    const lower = name.toLowerCase();
    const version = product.version.slice(1);
    const pin = `https://github.com/BatchRouter/${name}/releases/download/v${version}/`;
    const prefix = `${pin}${lower}-${version}-`;
    const card = page.match(new RegExp(`<article class="product ${product.id}"[\\s\\S]+?</article>`))?.[0];
    assert.ok(card);
    assert.ok(card.includes(`id="product-${product.id}" tabindex="-1"`));
    for (const filename of [
      'x86_64-pc-windows-msvc.zip',
      'aarch64-apple-darwin.tar.gz',
      'x86_64-apple-darwin.tar.gz',
      'x86_64-unknown-linux-gnu.tar.gz',
      'aarch64-pc-windows-msvc.zip', 'aarch64-unknown-linux-gnu.tar.gz',
    ]) {
      assert.ok(card.includes(`href="${prefix}${filename}"`), filename);
    }
    for (const filename of ['SHA256SUMS', 'install.ps1', 'install.sh']) {
      assert.ok(card.includes(`href="${pin}${filename}"`), filename);
    }
    assert.ok(card.includes(`<code>powershell -NoProfile -ExecutionPolicy Bypass -File .\\install.ps1 v${version}</code>`));
    assert.ok(card.includes(`<code>sh ./install.sh v${version}</code>`));
    assert.ok(card.includes(`href="${product.manual ?? `https://batchrouter.github.io/DocWiz/${lower}/`}"`));
    const mark = await readFile(new URL(`../src/assets/${product.icon}`, import.meta.url), 'utf8');
    assert.match(mark, /<svg\b/);
  }
  assert.ok(page.includes('href="https://batchrouter.github.io/DocWiz/">Read the DocWiz manuals</a>'));
});

test('links the native Windows ZipWiz downloads and the PowerShell and Unix install commands', () => {
  const product = products.find(({ name }) => name === 'ZipWiz');
  const { asset } = productUrls(product);
  assert.ok(page.includes(asset('zipwiz-windows-x64-setup.exe')));
  assert.ok(page.includes(asset('zipwiz-windows-arm64-cli.zip')));
  assert.ok(page.includes(asset('install.sh')));
  assert.ok(page.includes(asset('install.ps1')));
  assert.ok(page.includes(`<code>powershell -NoProfile -ExecutionPolicy Bypass -File .\\install.ps1 -Version ${product.version}</code>`));
  assert.ok(page.includes(`installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; https://batchrouter.github.io/ZipWiz/install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh --version ${product.version}`));
});

test('links the exact McpWiz archives, install commands, and client setup in its product card', () => {
  const card = page.match(/<article class="product mcp"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  const product = products.find(({ name }) => name === 'McpWiz');
  const version = product.version.slice(1);
  const release = `https://github.com/BatchRouter/McpWiz/releases/download/v${version}/`;
  const archives = {
    windows: [
      `mcpwiz-${version}-x86_64-pc-windows-msvc.zip`,
      `mcpwiz-${version}-aarch64-pc-windows-msvc.zip`,
    ],
    macos: [
      `mcpwiz-${version}-aarch64-apple-darwin.tar.gz`,
      `mcpwiz-${version}-x86_64-apple-darwin.tar.gz`,
    ],
    linux: [
      `mcpwiz-${version}-x86_64-unknown-linux-gnu.tar.gz`,
      `mcpwiz-${version}-aarch64-unknown-linux-gnu.tar.gz`,
    ],
  };

  assert.ok(card.includes('src="./assets/mcpwiz-mark.svg" alt=""'));
  assert.ok(card.includes('href="https://batchrouter.github.io/McpWiz/#connect"'));
  assert.ok(card.includes(`href="${release}SHA256SUMS"`));
  assert.ok(card.includes(`href="${release}mcpwiz-${version}.mcpb"`));
  for (const [platform, files] of Object.entries(archives)) {
    const pane = card.split(`class="platform-download ${platform}">`)[1].split('\n            </div>')[0];
    for (const file of files) assert.ok(pane.includes(`href="${release}${file}"`), file);
    if (platform === 'windows') {
      assert.ok(pane.includes('<code>scoop install https://raw.githubusercontent.com/BatchRouter/StartWiz/main/bucket/mcpwiz.json</code>'));
      assert.ok(pane.includes('Windows x64 or ARM64'));
      assert.ok(pane.includes(`href="${release}install.ps1"`));
      assert.ok(pane.includes(`-File .\\install.ps1 v${version}</code>`));
      assert.doesNotMatch(pane, /install\.sh/);
    } else {
      assert.ok(pane.includes(`href="${release}install.sh"`));
      assert.ok(pane.includes(`<code>sh ./install.sh v${version}</code>`));
      assert.ok(pane.includes(`installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; ${release}install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh v${version}`));
      assert.doesNotMatch(pane, /scoop install/);
    }
  }
});

test('pins McpWiz Scoop to both catalog ZIPs with both CLI names and a desktop shortcut', async () => {
  const manifest = JSON.parse(await readFile(new URL('../bucket/mcpwiz.json', import.meta.url), 'utf8'));
  const product = products.find(({ name }) => name === 'McpWiz');
  const { portable } = product.downloads.windows;
  const { site } = productUrls(product);

  assert.deepEqual(Object.keys(manifest).sort(), ['architecture', 'bin', 'description', 'homepage', 'license', 'shortcuts', 'version']);
  assert.equal(manifest.version, product.scoop.version.slice(1));
  assert.equal(manifest.homepage, site);
  assert.equal(manifest.license, 'Apache-2.0');
  assert.deepEqual(manifest.bin, ['mwz.exe', 'mcpwiz.exe']);
  assert.deepEqual(manifest.shortcuts, [['mcpwiz-desktop.exe', 'McpWiz']]);
  assert.deepEqual(Object.keys(manifest.architecture).sort(), ['64bit', 'arm64']);
  for (const [architecture, [, filename]] of [['64bit', portable[0]], ['arm64', portable[1]]]) {
    const pin = manifest.architecture[architecture];
    assert.deepEqual(Object.keys(pin).sort(), ['hash', 'url']);
    const filenameAtPin = filename.replace(product.version.slice(1), manifest.version);
    assert.equal(pin.url, productUrls({ ...product, version: product.scoop.version }).asset(filenameAtPin));
    assert.match(pin.hash, /^[a-f0-9]{64}$/);
  }
});

test('links each checked-in Scoop pin from the matching product release', async () => {
  const bucket = new URL('../bucket/', import.meta.url);
  const listed = releaseCatalog.filter(({ scoop }) => scoop);
  assert.deepEqual(
    (await readdir(bucket)).filter((file) => file.endsWith('.json')).sort(),
    listed.map(({ scoop }) => `${scoop.package}.json`).sort(),
  );
  for (const product of listed) {
    const manifest = JSON.parse(await readFile(new URL(`${product.scoop.package}.json`, bucket), 'utf8'));
    assert.equal(product.scoop.version, 'v' + manifest.version);
    const card = page.match(new RegExp('<article class="product ' + product.id + '"[\\s\\S]+?</article>'))?.[0];
    const label = product.scoop.version === product.version ? 'Scoop' : 'Scoop · ' + product.scoop.version;
    assert.ok(card?.includes('<dt>' + label + '</dt>'), product.name);
    const { asset } = productUrls({ ...product, version: product.scoop.version });
    const { primary, portable = [] } = product.downloads?.windows ?? {};
    const files = product.assets ?? [primary, ...portable];
    const archives = files.map(([, filename]) =>
      asset(filename.replaceAll(product.version.slice(1), manifest.version)));
    for (const { url, hash } of Object.values(manifest.architecture)) {
      assert.ok(archives.includes(url), url);
      assert.match(hash, /^[a-f0-9]{64}$/);
    }
  }
});

test('the installer links the published manuals plus the picker and workspace guides', () => {
  for (const { name } of [...releaseCatalog, { name: 'StartWiz' }, { name: 'CoreWiz' }]) {
    const url = name === 'LoginWiz' ? 'https://github.com/BatchRouter/LoginWiz/blob/v0.1.2/docs/releases/0.1.2.md'
        : `https://batchrouter.github.io/DocWiz/${name.toLowerCase()}/`;
    assert.equal(page.includes(`href="${url}"`), true, url);
  }
});

test('describes the complete BenchWiz suite in the catalog and native picker', () => {
  const product = products.find(({ name }) => name === 'BenchWiz');
  const card = page.match(/<article class="product bench"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  for (const text of [product.summary, card]) {
    assert.match(text, /27/);
    assert.match(text, /3D/);
    assert.match(text, /memory and storage/);
  }
});

test('links the CoreWiz source crate for Rust developers', () => {
  const card = page.match(/<article class="product corewiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  assert.ok(card.includes('For developers.'));
  const resource = developerResources.find(({ name }) => name === 'CoreWiz');
  assert.ok(card.includes(productUrls(resource).asset(`wiz-mounts-${resource.version.slice(1)}.crate`)));
  assert.ok(card.includes(productUrls(resource).asset('CoreWiz-Setup.ewz')));
  assert.doesNotMatch(card, /wiz-ui-[0-9.]+\.crate|StartWiz-Setup|scoop install/i);
});

test('the public report is reachable from StartWiz, deep 404s and the sitemap', async () => {
  const snapshot = 'https://batchrouter.github.io/StartWiz/report/';
  const sitemap = await readFile(new URL('../src/sitemap.xml', import.meta.url), 'utf8');
  const report = await readFile(new URL('../src/report/index.html', import.meta.url), 'utf8');
  assert.match(page.split('</header>')[0], /href="\.\/report\/">Wiz report<\/a>/);
  assert.ok(renderMissing(template).includes('href="/StartWiz/report/"'));
  assert.ok(sitemap.includes('<loc>' + snapshot + '</loc>'));
  assert.ok(report.includes('<link rel="canonical" href="' + snapshot + '">'));
});

for (const [file, html] of [['index.html', page], ['404.html', renderMissing(template)]]) {
  test(`${file} links every public catalog project from the footer`, () => {
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
    const projects = footer?.match(/<nav aria-label="Wiz projects">[\s\S]*?<\/nav>/)?.[0];
    assert.ok(projects);
    // LoginWiz is a sign-in experiment for disposable virtual machines.
    assert.doesNotMatch(projects, /LoginWiz/);
    for (const product of releaseCatalog) {
      if (product.id === 'loginwiz') continue;
      assert.ok(projects.includes(`href="${productUrls(product).site}">${product.name}</a>`), product.name);
    }
  });
}

test('builds a missing page whose links work at any depth', () => {
  const missing = renderMissing(template);
  assert.ok(missing.includes('href="/StartWiz/assets/wiz-shell.css"'));
  assert.ok(missing.includes('href="/StartWiz/#downloads"'));
  assert.doesNotMatch(missing, /(href|src)="(\.\/|#(?!main"))/);
});

test('ContextWiz lists its published archives and ExeWiz package without install scripts', () => {
  const product = products.find(({ name }) => name === 'ContextWiz');
  const { asset } = productUrls(product);
  const card = page.match(/<article class="product contextwiz"[\s\S]+?<\/article>/)[0];
  for (const file of ['contextwiz-windows-x64.zip', 'contextwiz-linux-x64.tar.gz',
    'contextwiz-macos-apple-silicon.tar.gz', 'contextwiz-macos-intel.tar.gz',
    'ContextWiz-Setup.ewz', 'contextwiz-icons-0.2.3.zip', 'contextwiz-0.2.3.crate', 'SHA256SUMS']) {
    assert.ok(card.includes(asset(file)), file);
  }
  assert.ok(card.includes('contextwiz-mark.svg'));
  assert.ok(card.includes('https://batchrouter.github.io/DocWiz/contextwiz/'));
  assert.doesNotMatch(card, /install\.(ps1|sh)|scoop install|windows-arm64|linux-arm64/);
});

test('MailWiz is a web-only cross-platform preview with reviewed account setup', () => {
  const product = products.find(({ name }) => name === 'MailWiz');
  const card = page.match(/<article class="product mail"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  assert.match(card, /Pre-release /);
  assert.match(card, /--demo to open a local message/);
  assert.doesNotMatch(card, /sample inbox/);
  assert.match(card, /Browser sign-in for Gmail and Outlook requires a registered desktop app/);
  assert.ok(product.prerelease);
  assert.ok(!archivedProducts.some(({ name }) => name === 'MailWiz'));
  assert.ok(card.includes('href="https://batchrouter.github.io/MailWiz/">MailWiz</a>'));
  assert.ok(card.includes('href="https://batchrouter.github.io/DocWiz/mailwiz/"'));
  assert.ok(card.includes('href="https://github.com/BatchRouter/MailWiz"'));
  assert.ok(page.includes('href="https://batchrouter.github.io/MailWiz/">MailWiz</a></li>'));
  for (const file of ['MailWiz-Setup.ewz', 'MailWiz-windows-arm64.zip', 'MailWiz-macos-apple-silicon.tar.gz',
    'MailWiz-linux-x64.tar.gz', 'mailwiz-macos-universal.pkg', 'mailwiz-linux-arm64.AppImage']) {
    assert.ok(card.includes(productUrls(product).asset(file)), file);
  }
  assert.ok(card.includes(productUrls(product).guide));
  assert.doesNotMatch(card, /scoop install|StartWiz-Setup/);
});

test('NoteWiz links the writing guide and ExeWiz package and indexes encrypted sync', () => {
  const product = products.find(({ name }) => name === 'NoteWiz');
  const card = page.match(/<article class="product note"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  assert.match(card, /id="product-note"/);
  assert.match(card, /data-search="NoteWiz .*Markdown.*backlinks.*automatic.*encrypted/);
  assert.ok(card.includes('href="https://batchrouter.github.io/NoteWiz/#write"'));
  assert.ok(card.includes(productUrls(product).asset('NoteWiz-Setup.ewz')));
  assert.ok(card.includes('notewiz-mark.svg'));
  assert.ok(card.includes('https://batchrouter.github.io/DocWiz/notewiz/'));
});

test('TermWiz links both architectures and its native installers on all three systems', () => {
  const card = page.match(/<article class="product term"[\s\S]+?<\/article>/)[0];
  const { asset } = productUrls(products.find(({ name }) => name === 'TermWiz'));
  for (const arch of ['x64', 'arm64']) {
    for (const file of [`termwiz-windows-${arch}-setup.exe`, `termwiz-windows-${arch}.zip`,
      `termwiz-linux-${arch}.AppImage`, `termwiz-linux-${arch}.deb`, `termwiz-linux-${arch}.rpm`]) {
      assert.ok(card.includes(asset(file)), file);
    }
  }
  for (const file of ['TermWiz-Setup.ewz', 'install.ps1', 'install.sh', 'termwiz-macos-universal.dmg',
    'termwiz-macos-universal.pkg', 'termwiz-macos-apple-silicon.tar.gz', 'termwiz-macos-intel.tar.gz']) {
    assert.ok(card.includes(asset(file)), file);
  }
});

test('ranks popular tools and updates visible versions, embedded data and StoreWiz commands together', () => {
  const entries = structuredClone(releaseCatalog);
  entries.find(p => p.id === 'store').version = 'v9.8.7';
  const stars = new Map([['StoreWiz', 120], ['ZipWiz', 1040], ['ShellWiz', 5], ['CopyWiz', 3],
    ['GrepWiz', 1], ['SearchWiz', 0]]);
  const live = renderPage(template, { entries, stars, generatedAt: '2026-12-28T10:00:00Z' });
  assert.match(live, /StoreWiz v9\.8\.7/);
  assert.ok(live.includes('StoreWiz/releases/download/v9.8.7/install.sh | sh'));
  assert.ok(live.includes('"softwareVersion": "9.8.7"'));
  assert.ok(live.includes('SearchWiz · 0 GitHub stars'));
  assert.ok(live.includes('GrepWiz · 1 GitHub star"'));
  assert.ok(live.includes('ZipWiz/stargazers'));
  const popular = live.split('id="trending"')[1].split('</nav>')[0];
  assert.deepEqual([...popular.matchAll(/href="#product-([^"]+)"/g)].map(m => m[1]), ['zip', 'shellwiz', 'copy', 'grep']);
  assert.ok(live.indexOf('id="product-zip"') < live.indexOf('id="product-copy"'));
  assert.ok(live.indexOf('id="product-grep"') < live.indexOf('id="product-search"'));
  assert.doesNotMatch(page, /class="star-count"|id="trending"/);
});

test('shows every native installer and script and points to the exact product release', () => {
  for (const product of releaseCatalog) {
    const { asset, release } = productUrls(product);
    const card = page.match(new RegExp(`<article class="product ${product.id}"[\\s\\S]+?</article>`))[0];
    assert.ok(card.includes(`href="${release}"`), product.name);
    for (const [, file] of [...(product.additionalAssets ?? []), ...(product.assets ?? [])]) {
      assert.ok(card.includes(`href="${asset(file)}"`), file);
    }
    for (const [, url] of product.research ?? []) {
      if (url.includes('/tree/v')) assert.ok(url.includes(`/tree/${product.version}/`), url);
    }
    if (product.downloads) {
      for (const { id } of platforms) {
        const script = scriptFor(product, id);
        if (script) assert.ok(card.includes(`href="${asset(script.file)}"`), product.name);
      }
    }
  }
  const { asset } = productUrls(products.find(({ name }) => name === 'ExeWiz'));
  const card = page.match(/<article class="product exe"[\s\S]+?<\/article>/)[0];
  assert.ok(card.includes(asset('install.ps1')));
  assert.doesNotMatch(card, /-File .\\install\.ps1/);
});

test('keeps LoginWiz in developer resources with recovery guidance before the downloads', () => {
  const card = page.match(/<article class="product loginwiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card && card.includes('Pre-release <a href="https://github.com/BatchRouter/LoginWiz/releases/tag/v0.1.2">v0.1.2</a>'));
  assert.match(card, /disposable virtual machine/);
  assert.ok(card.includes('Read the recovery notes'));
  assert.ok(card.indexOf('Read the recovery notes') < card.indexOf('/releases/download/'));
  assert.ok(card.indexOf('Read the recovery notes') < card.indexOf('class="artifact-downloads"'));
  assert.doesNotMatch(card, /platform-download|scoop install|exewiz-download|install\.ps1/);
  assert.equal((card.match(/releases\/download\/v0\.1\.2\//g) ?? []).length, 4);
  assert.ok(!products.some(({ name }) => name === 'LoginWiz'));
  assert.ok(!windowsPreviews.some(({ name }) => name === 'LoginWiz'));
});

test('StoreWiz and product cards show one badge through day four only', () => {
  const now = Date.parse('2026-03-01T10:00:00Z');
  const ago = days => new Date(now - days * 86400000).toISOString();
  const render = (publishedAt, firstPublishedAt) => renderPage(template, {
    entries: releaseCatalog.map(p => p.id === 'store' ? { ...p, publishedAt, firstPublishedAt } : p),
    generatedAt: ago(0),
  });
  const debut = render(ago(1), ago(4.999));
  assert.equal(debut.match(/>New app</g).length, 2);
  assert.doesNotMatch(debut, />New release</);
  for (const first of [ago(5), undefined, 'unknown', ago(-1)]) {
    const update = render(ago(4.999), first);
    assert.equal(update.match(/>New release</g).length, 2);
    assert.doesNotMatch(update, /data-app-until/);
  }
  for (const date of [ago(5), ago(-1), undefined, 'invalid']) {
    assert.doesNotMatch(render(date, date), /data-release-until/);
  }
});
