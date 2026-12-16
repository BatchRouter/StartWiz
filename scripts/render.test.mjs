import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { developerResources, platforms, products, releaseCatalog, scriptFor, windowsPreviews } from '../src/products.mjs';
import { productUrls, renderPage } from './render.mjs';
import { verify } from './verify-downloads.mjs';

const template = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
const { version: startWizVersion } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const page = renderPage(template, startWizVersion);
const startWiz = productUrls({ name: 'StartWiz', version: `v${startWizVersion}` });
const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');

test('leads with the versioned universal installer and keeps both terminal commands', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  const firstSection = readme.split('## Install\n')[1].split('\n## ')[0];
  const intro = page.slice(page.indexOf('<h1 id="intro-title">'), page.indexOf('<section class="shell downloads"'));
  const installerUrl = startWiz.asset('StartWiz-Setup.ewz');
  const installerLink = intro.indexOf(`href="${installerUrl}"`);
  assert.ok(installerLink >= 0);
  assert.ok(installerLink < intro.indexOf('id="terminal"'));
  assert.ok(firstSection.includes(installerUrl));
  assert.ok(firstSection.indexOf(installerUrl) < firstSection.indexOf('### Terminal picker'));
  assert.ok(intro.includes(`href="${startWiz.asset('SHA256SUMS')}"`));
  assert.ok(firstSection.includes(startWiz.asset('SHA256SUMS')));
  assert.match(intro, /Windows, macOS and Linux · x64 and ARM64/);
  assert.ok(intro.includes('href="https://batchrouter.github.io/ExeWiz/#download"'));
  assert.match(intro, /Available tools vary by system/);
  const commands = {
    'install.ps1': 'irm https://batchrouter.github.io/StartWiz/install.ps1 | iex',
    'install.sh': 'curl -fsSL https://batchrouter.github.io/StartWiz/install.sh | sh',
  };
  for (const [script, command] of Object.entries(commands)) {
    assert.ok(intro.includes(`<code>${command}</code>`));
    assert.ok(intro.includes(`href="./${script}"`));
    assert.ok(firstSection.includes(command));
  }
  assert.equal((intro.match(/data-copy-command hidden/g) ?? []).length, 2);
  assert.match(intro, /href="#downloads">Browse individual downloads/);
});

test('offers one universal installer before native downloads for every installable tool', () => {
  const allInstallers = [...page.matchAll(/href="([^"]+\/[^/"]+-Setup\.ewz)"/g)].map(([, url]) => url);
  assert.equal(allInstallers.length, 16);
  assert.deepEqual(allInstallers, [
    startWiz.asset('StartWiz-Setup.ewz'),
    ...[...products, ...windowsPreviews].map(({ name }) => startWiz.asset(`${name}-Setup.ewz`)),
  ]);
  const installable = [...products, ...windowsPreviews];
  const offline = [...page.matchAll(/class="primary offline-download" href="([^"]+)"/g)].map(([, url]) => url);
  assert.deepEqual(offline, installable.map(({ name }) => startWiz.asset(`${name}.ewz`)));
  for (const product of installable) {
    const card = page.match(new RegExp(`<article class="product ${product.id}"[\\s\\S]+?</article>`))?.[0];
    assert.ok(card);
    const installer = card.indexOf(`href="${startWiz.asset(`${product.name}-Setup.ewz`)}"`);
    const native = card.indexOf(product.prerelease ? 'class="artifact-downloads"' : 'class="platform-download windows"');
    const offline = card.indexOf(`href="${startWiz.asset(`${product.name}.ewz`)}"`);
    assert.ok(installer >= 0 && installer < offline && offline < native, product.name);
    assert.ok(card.includes(`href="${startWiz.asset('SHA256SUMS')}"`));
    if (product.prerelease) assert.match(card, /Requires Windows 11 x64/);
    else if (['CopyWiz', 'ZipWiz', 'McpWiz'].includes(product.name)) assert.match(card, /Windows, Linux and macOS on x64 or ARM64/);
    else assert.match(card, /Windows and Linux on x64. macOS on Intel or Apple silicon/);
    if (product.name === 'ShellWiz') assert.match(card, /standalone preview/);
  }
  const rerendered = renderPage(template, '9.8.7');
  assert.ok(rerendered.includes('https://github.com/BatchRouter/StartWiz/releases/download/v9.8.7/StartWiz-Setup.ewz'));
  assert.ok(rerendered.includes('https://github.com/BatchRouter/StartWiz/releases/download/v9.8.7/SHA256SUMS'));
  assert.ok(!rerendered.includes(startWiz.asset('StartWiz-Setup.ewz')));
});

test('shows every catalog mark and includes previews in the jump picker', async () => {
  const picker = page.match(/<details class="tool-picker">[\s\S]+?<\/details>/)?.[0];
  assert.ok(picker);
  const markHashes = new Set();
  for (const { id, name, prerelease } of releaseCatalog) {
    const file = `${name.toLowerCase()}-mark.svg`;
    const mark = await readFile(new URL(`../src/assets/${file}`, import.meta.url), 'utf8');
    assert.match(mark, /viewBox="0 0 32 32"/);
    markHashes.add(mark);
    assert.ok(page.includes(`src="./assets/${file}" alt="" width="48" height="48"`), name);
    if ([...products, ...windowsPreviews].some(product => product.name === name)) {
      const row = picker.split(`href="#product-${id}"`)[1]?.split('</li>')[0];
      assert.ok(row?.includes(`src="./assets/${file}" alt="" width="32" height="32"`), name);
      assert.equal(row.includes('<small>Preview</small>'), Boolean(prerelease), name);
    }
  }
  assert.equal(markHashes.size, releaseCatalog.length);
});

const shortCommands = {
  BenchWiz: 'bwiz', DiskWiz: 'dwz', GrepWiz: 'gwz', HashWiz: 'hwz',
  WatchWiz: 'wwz', ApiWiz: 'awz', McpWiz: 'mwz', TaskWiz: 'twz',
};

test('shows the short desktop commands and terminal entry points', () => {
  for (const [name, short] of Object.entries(shortCommands)) {
    const { id } = products.find(product => product.name === name);
    const card = page.match(new RegExp(`<article class="product ${id}"[\\s\\S]+?</article>`))?.[0];
    assert.ok(card?.includes(`<code>${short} desktop</code>`), name);
    assert.ok(card.includes(`<p>Terminal <code>${short} `), name);
    assert.match(card, new RegExp(`data-search="[^"]+ ${short}"`));
  }
  assert.ok(page.includes('<code>dwz tui</code>'));
  assert.ok(page.includes('<code>mwz --root &lt;directory&gt;</code>'));
  assert.ok(page.includes('<code>twz tui</code>'));
});

test('exposes the native platform controls and all product/platform combinations', () => {
  assert.equal((page.match(/type="radio" name="platform"/g) ?? []).length, platforms.length);
  assert.equal((page.match(/value="[^"]+" checked>/g) ?? []).length, 1);
  for (const { id } of platforms) {
    assert.ok(page.includes(`id="platform-${id}"`));
    assert.ok(css.includes(`#platform-${id}:checked`));
    assert.equal(page.split(`class="platform-download ${id}"`).length - 1, products.length);
  }
  assert.doesNotMatch(page, /<!-- (UNIVERSAL_INSTALLER|INSTALLER_SHA256|TOOL_PICKER|PLATFORM_PICKER|PRODUCTS|WINDOWS_PREVIEWS|DEVELOPER_RESOURCES|HASH_COMMANDS) -->/);
});

test('describes the complete crawlable catalog in the page schema', () => {
  const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'CollectionPage');
  assert.equal(schema.mainEntity['@type'], 'ItemList');
  assert.equal(schema.mainEntity.numberOfItems, releaseCatalog.length);
  assert.deepEqual(schema.mainEntity.itemListElement.map(({ position, item }) => ({
    position, name: item.name, url: item.url, version: item.softwareVersion,
  })), releaseCatalog.map((product, index) => ({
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
    assert.deepEqual(item.operatingSystem, ['Windows 11 x64']);
  }
  for (const { item } of schema.mainEntity.itemListElement.slice(-developerResources.length)) {
    if (item.name === 'ExeWiz') {
      assert.equal(item['@type'], 'SoftwareApplication');
      assert.deepEqual(item.operatingSystem, ['Windows x64', 'Windows ARM64', 'macOS Intel', 'macOS Apple silicon', 'Linux x64', 'Linux ARM64']);
    } else {
      assert.equal(item['@type'], 'WebApplication');
      assert.equal(item.operatingSystem, undefined);
    }
  }
});

test('links the independent Windows preview releases and developer downloads in separate groups', () => {
  const previews = page.match(/<section class="catalog-group" aria-labelledby="windows-previews">[\s\S]+?<\/section>/)?.[0];
  const resources = page.match(/<section class="catalog-group" aria-labelledby="developer-resources">[\s\S]+?<\/section>/)?.[0];
  assert.ok(previews && resources);
  assert.match(resources, /263 Wiz Sunset designs, including 21 suite and product marks/);
  assert.match(previews, /Windows 11 x64 previews/);
  const expectedVersions = { ShellWiz: 'v0.1.13', FileWiz: 'v0.1.3', KeyWiz: 'v0.1.3' };
  assert.equal((previews.match(/<p class="version">Pre-release /g) ?? []).length, Object.keys(expectedVersions).length);
  for (const [name, version] of Object.entries(expectedVersions)) {
    const card = previews.match(new RegExp(`<article class="product ${name.toLowerCase()}"[\\s\\S]+?<\\/article>`))?.[0];
    assert.ok(card);
    assert.ok(card.includes(`<p class="version">Pre-release ${version}</p>`), name);
    const repo = `https://github.com/BatchRouter/${name}`;
    for (const url of [
      `${repo}/releases/download/${version}/${name}-windows-x64.zip`,
      `${repo}/releases/download/${version}/SHA256SUMS`,
      `${repo}/releases/tag/${version}`,
      `https://batchrouter.github.io/${name}/`,
    ]) assert.ok(card.includes(`href="${url}"`), url);
    assert.doesNotMatch(card, /Scoop|install\.(ps1|sh)|platform-download/i);
  }
  const coreWiz = 'https://github.com/BatchRouter/CoreWiz/releases/download/v0.3.0/';
  for (const asset of ['wiz-ui-0.3.0.crate', 'wiz-mounts-0.3.0.crate', 'SHA256SUMS']) {
    assert.ok(resources.includes(`href="${coreWiz}${asset}"`), asset);
  }
  const designWiz = 'https://github.com/BatchRouter/DesignWiz/releases';
  for (const url of [
    'https://batchrouter.github.io/DesignWiz/#wiz-sunset',
    `${designWiz}/tag/v0.6.0`,
    `${designWiz}/download/v0.6.0/Wiz-Sunset-0.6.0.zip`,
    `${designWiz}/download/v0.6.0/DesignWiz-gallery-0.6.0.zip`,
    `${designWiz}/download/v0.6.0/batchrouter-designwiz-0.6.0.tgz`,
    `${designWiz}/download/v0.6.0/SHA256SUMS`,
  ]) assert.ok(resources.includes(`href="${url}"`), url);
  const docWiz = developerResources.find(({ name }) => name === 'DocWiz');
  assert.equal(docWiz.version, 'v0.2.1');
  const docUrls = productUrls(docWiz);
  const card = resources.match(/<article class="product docwiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  for (const url of [docUrls.site, docUrls.release, docUrls.asset(docWiz.checksums),
    docUrls.asset(`docwiz-${docWiz.version}.zip`)]) assert.ok(card.includes(`href="${url}"`), url);
  assert.doesNotMatch(card, /scoop install|platform-download/);
});

test('links all six ExeWiz preview archives and its offline manual', async () => {
  const resources = page.match(/<section class="catalog-group" aria-labelledby="developer-resources">[\s\S]+?<\/section>/)?.[0];
  const card = resources?.match(/<article class="product exewiz"[\s\S]+?<\/article>/)?.[0];
  assert.ok(card);
  assert.ok(card.includes('<p class="version">Pre-release v0.5.0</p>'));
  assert.ok(card.includes('src="./assets/exewiz-mark.svg" alt=""'));
  const mark = await readFile(new URL('../src/assets/exewiz-mark.svg', import.meta.url), 'utf8');
  assert.match(mark, /<svg\b/);
  const repo = 'https://github.com/BatchRouter/ExeWiz';
  const download = `${repo}/releases/download/v0.5.0`;
  for (const [file, label] of [
    ['ExeWiz-0.5.0-windows-x64.zip', 'Windows x64 ZIP'],
    ['ExeWiz-0.5.0-windows-arm64.zip', 'Windows ARM64 ZIP'],
    ['ExeWiz-0.5.0-macos-x64.tar.gz', 'macOS Intel'],
    ['ExeWiz-0.5.0-macos-arm64.tar.gz', 'macOS Apple silicon'],
    ['ExeWiz-0.5.0-linux-x64.tar.gz', 'Linux x64 tar.gz'],
    ['ExeWiz-0.5.0-linux-arm64.tar.gz', 'Linux ARM64 tar.gz'],
    ['ExeWiz-Manual.html', 'Offline manual (HTML)'],
  ]) {
    assert.ok(card.includes(`href="${download}/${file}" aria-label="Download ExeWiz ${label}">${label}</a>`));
  }
  for (const url of [
    'https://batchrouter.github.io/ExeWiz/',
    `${repo}/releases/tag/v0.5.0`,
    `${download}/SHA256SUMS`,
  ]) assert.ok(card.includes(`href="${url}"`), url);
  assert.doesNotMatch(card, /Windows 11|scoop install|platform-download/);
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
    querySelectorAll: (selector) => selector === '.catalog-group' ? groups : cards,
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
  const fixture = (product, { prerelease = product.prerelease, omitHash } = {}) => {
    const filenames = product.assets.map(([, filename]) => filename);
    const urls = productUrls(product);
    return async (url) => {
      if (url === `https://api.github.com/repos/BatchRouter/${product.name}/releases/tags/${product.version}`) {
        return Response.json({
          draft: false,
          prerelease,
          assets: [...filenames, product.checksums].map((name) => ({ name, digest: `sha256:${digest}` })),
        });
      }
      assert.equal(url, urls.asset(product.checksums));
      return new Response(filenames.filter((filename) => filename !== omitHash).map((filename) => `${digest}  ${filename}\n`).join(''));
    };
  };
  for (const preview of windowsPreviews) {
    assert.equal(await verify(preview, fixture(preview)), 1);
  }
  const [preview] = windowsPreviews;
  await assert.rejects(verify(preview, fixture(preview, { prerelease: false })), /Expected a pre-release/);
  const designWiz = developerResources.find(({ name }) => name === 'DesignWiz');
  assert.equal(await verify(designWiz, fixture(designWiz)), 3);
  const docWiz = developerResources.find(({ name }) => name === 'DocWiz');
  assert.equal(await verify(docWiz, fixture(docWiz)), 1);
  const exeWiz = developerResources.find(({ name }) => name === 'ExeWiz');
  assert.equal(await verify(exeWiz, fixture(exeWiz)), 7);
  await assert.rejects(verify(exeWiz, fixture(exeWiz, { prerelease: false })), /Expected a pre-release/);
  const omitHash = 'batchrouter-designwiz-0.6.0.tgz';
  await assert.rejects(verify(designWiz, fixture(designWiz, { omitHash })), /Missing SHA-256 entries: batchrouter-designwiz-0\.6\.0\.tgz/);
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

test('links the versioned archives and their positional installer commands', async () => {
  const releases = {
    DiskWiz: '0.2.0', ApiWiz: '0.2.0', GrepWiz: '0.2.0', HashWiz: '0.2.0',
    WatchWiz: '0.2.0', BenchWiz: '0.2.0', TaskWiz: '0.1.0',
  };
  for (const [name, version] of Object.entries(releases)) {
    const product = products.find((entry) => entry.name === name);
    const lower = name.toLowerCase();
    assert.equal(product.version, `v${version}`);
    const pin = `https://github.com/BatchRouter/${name}/releases/download/v${version}/`;
    const prefix = `${pin}${lower}-${version}-`;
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
    assert.ok(card.includes(`<code>powershell -NoProfile -ExecutionPolicy Bypass -File .\\install.ps1 v${version}</code>`));
    assert.ok(card.includes(`<code>sh ./install.sh v${version}</code>`));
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
      assert.ok(pane.includes(`<code>sh ./install.sh v${version}</code>`));
      assert.ok(pane.includes(`installer=$(curl -q -fsSL --proto &#39;=https&#39; --proto-redir &#39;=https&#39; ${release}install.sh) &amp;&amp; [ -n &quot;$installer&quot; ] &amp;&amp; sh -c &quot;$installer&quot; sh v${version}`));
      assert.doesNotMatch(pane, /scoop install/);
    }
  }
});

test('pins McpWiz Scoop to both catalog ZIPs with both console shims and the desktop shortcut', async () => {
  const manifest = JSON.parse(await readFile(new URL('../bucket/mcpwiz.json', import.meta.url), 'utf8'));
  const product = products.find(({ name }) => name === 'McpWiz');
  const { primary, portable } = product.downloads.windows;
  const { asset, site } = productUrls(product);

  assert.deepEqual(Object.keys(manifest).sort(), ['architecture', 'bin', 'description', 'homepage', 'license', 'shortcuts', 'version']);
  assert.equal(manifest.version, product.version.slice(1));
  assert.equal(manifest.homepage, site);
  assert.equal(manifest.license, 'Apache-2.0');
  assert.deepEqual(manifest.bin, ['mwz.exe', 'mcpwiz.exe']);
  assert.deepEqual(manifest.shortcuts, [['mwz.exe', 'McpWiz', 'desktop']]);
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
    const short = shortCommands[product.name];
    if (short) {
      assert.deepEqual(manifest.bin, [`${short}.exe`, `${product.scoop.package}.exe`]);
      assert.deepEqual(manifest.shortcuts, [[`${short}.exe`, product.name, 'desktop']]);
    } else if (product.name === 'CopyWiz') {
      assert.deepEqual(manifest.bin, ['copywiz.exe', 'cwz.exe']);
      assert.deepEqual(manifest.shortcuts, [['copywiz-desktop.exe', 'CopyWiz']]);
    }
    const { asset } = productUrls(product);
    const { primary, portable = [] } = product.downloads.windows;
    const archives = [primary, ...portable].map(([, filename]) => asset(filename));
    for (const { url, hash } of Object.values(manifest.architecture)) {
      assert.ok(archives.includes(url), url);
      assert.match(hash, /^[a-f0-9]{64}$/);
    }
  }
});

test('the installer links each DocWiz catalog manual plus the picker and workspace guides', () => {
  for (const { name } of [...releaseCatalog, { name: 'StartWiz' }]) {
    const url = `https://batchrouter.github.io/DocWiz/${name.toLowerCase()}/`;
    assert.equal(page.includes(`href="${url}"`), true, url);
  }
});
