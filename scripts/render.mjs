import { developerResources, platforms, products, releaseCatalog, scriptFor, windowsPreviews } from '../src/products.mjs';

export const escape = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

// The one-line description that every Wiz website uses for an app. `summary` in
// the catalog also feeds the setup programs, so it keeps its own wording.
export const sentences = {
  SpaceWiz: 'See what filled your disk and follow the biggest blocks down to the files.',
  SearchWiz: 'Find a file or folder by name, with an index that stays on your computer.',
  CopyWiz: 'Copy a folder, verify every byte and see which file details made it across.',
  ZipWiz: 'Pack, browse, test and restore archives from the desktop or the command line.',
  SortWiz: 'Sort a folder full of files into folders by what is in them.',
  HashWiz: 'Check that files are complete and find files with the same content.',
  GrepWiz: 'Search inside files and look at replacements before you make them.',
  WatchWiz: 'See files change live, or send the changes to a script.',
  BenchWiz: 'Compare scores from 27 CPU, graphics, memory and storage benchmarks, including 3D scenes.',
  BootWiz: 'Write an image to a USB drive or memory card and verify it. This erases the selected drive.',
  ApiWiz: 'Send HTTP requests, read the responses and keep the calls you want to run again.',
  TaskWiz: 'See which programs use your processor, memory and disk.',
  McpWiz: 'Let an AI assistant use the Wiz tools, with your permission.',
  DiskWiz: 'See your disks and partitions, plan changes and make new disk images.',
  ShellWiz: 'Replace the Windows taskbar with one you can arrange yourself.',
  FileWiz: 'Open folders in tabs, preview files and stay on the keyboard.',
  KeyWiz: 'Give the ShellWiz actions you use most a shortcut of their own.',
  ExeWiz: 'Run, install and build apps packed in one .ewz file.',
  NoteWiz: 'Write Markdown notes offline and see links in a graph. Sync encrypted copies manually or automatically.',
  TermWiz: 'Run PowerShell, WSL, Bash and other shells in tabs and split panes.',
  StoreWiz: 'Find an app, install it with one click and keep it up to date.',
};

const describe = ({ name, summary }) => sentences[name] ?? summary;

const taskGroups = [
  { id: 'find', label: 'Find files', title: 'Find files and track changes', ids: ['search', 'grep', 'watch'] },
  { id: 'protect', label: 'Organize files', title: 'Copy, archive, verify and sort files', ids: ['copy', 'zip', 'hash', 'sort', 'contextwiz'] },
  { id: 'storage', label: 'Drives & performance', title: 'Manage drives and check performance', ids: ['space', 'disk', 'boot', 'task', 'bench'] },
  { id: 'integrate', label: 'Mail, notes & tools', title: 'Read email, plan your day and work with notes and developer tools', ids: ['term', 'api', 'mcp', 'note', 'mail'] },
  { id: 'install-tools', label: 'Install apps', title: 'Install and run apps', ids: ['store', 'exe'] },
];

const isPreview = (product) => windowsPreviews.some(p => p.id === product.id);
const isResource = (product) => developerResources.some(p => p.id === product.id);

// Show through day four, expiring at exactly five elapsed days.
function releaseBadge(entry, now) {
  const lifetime = 5 * 24 * 60 * 60 * 1000;
  const published = Date.parse(entry.publishedAt);
  const first = Date.parse(entry.firstPublishedAt);
  if (!(published <= now && now < published + lifetime)) return '';
  const debut = !isResource(entry) && first <= published && now < first + lifetime;
  const app = debut ? ` data-app-until="${first + lifetime}"` : '';
  return `<span class="fresh" data-release-until="${published + lifetime}"${app}>${debut ? 'New app' : 'New release'}</span>`;
}

function directory(entries, stars, now) {
  const byId = new Map(entries.map(entry => [entry.id, { ...entry, stars: stars.get(entry.name), badge: releaseBadge(entry, now) }]));
  const rank = (a, b) => (b.stars ?? -1) - (a.stars ?? -1);
  const groups = taskGroups.map(group => ({
    ...group, items: group.ids.map(id => byId.get(id)).sort(rank),
  }));
  const ordered = groups.flatMap(group => group.items);
  if (ordered.includes(undefined) || new Set(ordered).size !== products.length || ordered.length !== products.length) {
    throw new Error('Each StartWiz tool must appear in exactly one task group');
  }
  const previews = windowsPreviews.map(p => byId.get(p.id)).sort(rank);
  const resources = developerResources.map(p => byId.get(p.id)).sort(rank);
  const catalog = [...ordered, ...previews, ...resources];
  const popular = catalog.filter(p => p.stars > 0 && p.id !== 'store')
    .sort((a, b) => rank(a, b) || a.name.localeCompare(b.name, 'en')).slice(0, 5);
  return { groups, previews, resources, catalog, popular, store: byId.get('store') };
}

export function productUrls({ name, version, manual, walkthrough, site, downloads }) {
  const source = `https://github.com/BatchRouter/${name}`;
  const docs = `https://batchrouter.github.io/DocWiz/${name.toLowerCase()}/`;
  return {
    source,
    site: site ?? `https://batchrouter.github.io/${name}/`,
    manual: manual ?? docs,
    guide: walkthrough ?? (downloads ? docs : manual ?? docs),
    release: `${source}/releases/tag/${version}`,
    asset: (filename) => `${source}/releases/download/${version}/${filename}`,
  };
}

function renderCommand(product, platform, method, label, command) {
  const copyLabel = `Copy ${label} command for ${product.name} on ${platform.name}`;
  return `<div class="install-command">
                      <code>${escape(command)}</code>
                      <button type="button" class="command-copy" aria-label="${escape(copyLabel)}" data-wiz-install-copy data-wiz-product="${product.name.toLowerCase()}" data-wiz-os="${platform.id}" data-wiz-method="${method}" hidden>Copy</button>
                      <span role="status"></span>
                    </div>`;
}

function renderScoop(product, platform) {
  const { scoop } = product;
  return `
                  <dt>Scoop${scoop.version && scoop.version !== product.version ? ' · ' + scoop.version : ''}</dt>
                  <dd>
                    <p>Requires ${escape(scoop.architecture)} and <a href="https://scoop.sh/">Scoop</a>.</p>
                    ${scoop.scope ? `<p>${escape(scoop.scope)}</p>` : ''}
                    ${renderCommand(product, platform, 'scoop', 'Scoop', `scoop install https://raw.githubusercontent.com/BatchRouter/StartWiz/main/bucket/${scoop.package}.json`)}
                  </dd>`;
}

function renderPlatform(product, platform, asset) {
  const { primary, installers, portable, requirements } = product.downloads[platform.id];
  const script = scriptFor(product, platform.id);

  const link = ([label, filename], primary = false) => {
    const accessibleName = `${label} – ${product.name} on ${platform.name}`;
    return `<a${primary ? ' class="primary"' : ''} href="${asset(filename)}" aria-label="${escape(accessibleName)}">${escape(label)}</a>`;
  };

  const group = (title, items) => items?.length
    ? `<dt>${title}</dt><dd><ul>${items.map((item) => `<li>${link(item)}</li>`).join('')}</ul></dd>`
    : '';
  const scoop = platform.id === 'windows' && product.scoop;
  const scoopOption = scoop ? renderScoop(product, platform) : '';
  const quickOption = script?.quickCommand ? `
                  <dt>Terminal install</dt>
                  <dd>
                    <p class="requirements">${escape(script.requirements)}</p>
                    ${renderCommand(product, platform, 'quick-install', 'terminal install', script.quickCommand)}
                  </dd>` : '';
  const scriptOption = script ? `
                  <dt>Install script</dt>
                  <dd>
                    <p>${link([`Download ${script.file}`, script.file])} and <a href="#verify">verify its hash</a>. Then run it from your downloads folder.</p>
                    ${script.quickCommand ? '' : `<p class="requirements">${escape(script.requirements)}</p>`}
                    ${renderCommand(product, platform, 'script', 'install script', script.command)}
                  </dd>` : '';
  const platformRequirements = requirements
    ? `\n              <p class="requirements">${escape(requirements)}</p>`
    : '';
  const optionsLabel = script || scoop ? 'Other downloads and commands' : 'Other downloads';

  return `            <div class="platform-download ${platform.id}">
              <h4>${platform.name} downloads</h4>
              ${link(primary, true)}${platformRequirements}
              <details class="options">
                <summary>${optionsLabel}<span class="visually-hidden"> for ${product.name} on ${platform.name}</span></summary>
                <dl class="alt-downloads">
                  ${group('Other installers', installers)}
                  ${group('Portable', portable)}${scoopOption}${quickOption}${scriptOption}
                </dl>
              </details>
            </div>`;
}

function productMark(name) {
  return `<img class="glyph" src="./assets/${escape(name.toLowerCase())}-mark.svg" alt="" width="48" height="48">`;
}

function renderPackages(product) {
  const { name, assets, downloads, scoop } = product;
  const { asset } = productUrls(product);
  if (downloads) return platforms.map((platform) => renderPlatform(product, platform, asset)).join('\n');

  // Developer resources already show their first asset as the main download.
  const packages = isPreview(product) ? assets : assets.slice(1);
  const links = packages.map(([label, filename], index) =>
    `              <a${index === 0 ? ' class="primary"' : ''} href="${asset(filename)}" aria-label="${escape(`Download ${name} ${label}`)}">${escape(label)}</a>`);
  const commands = scoop ? `
            <details class="options">
              <summary>Other commands<span class="visually-hidden"> for ${name} on Windows</span></summary>
              <dl class="alt-downloads">${renderScoop(product, platforms[0])}
              </dl>
            </details>` : '';
  return `            <div class="artifact-downloads">
${links.join('\n')}
            </div>${commands}`;
}

function renderProduct(product, groupTitle = '') {
  const { id, name, version, task, summary, keywords, clientSetup, checksums, related, research = [], additionalAssets = [] } = product;
  const { source, site, manual, guide, release, asset } = productUrls(product);
  const guideLink = id === 'loginwiz'
    ? `<a class="guide" href="${guide}">Read the recovery notes</a>`
    : `<a class="guide" href="${guide}">${name} guide</a>`;
  let download = `<a class="primary" href="${release}" aria-label="Download ${name} from its GitHub releases">Download ${name}</a>`;
  if (isResource(product)) {
    const [label, filename] = product.assets[0];
    download = `<a class="primary" href="${asset(filename)}" aria-label="Download ${name} ${escape(label)}">${escape(label)}</a>`;
  }
  const actions = id === 'loginwiz' ? [guideLink, download] : [download, guideLink];
  const note = product.processors ? `Windows 11 on ${product.processors.join(' or ')}, or Linux x64.` : product.note;
  const warning = note ? `\n            <p class="preview-requirements">${escape(note)}</p>` : '';
  const setupLink = clientSetup
    ? `\n              <a href="${escape(clientSetup)}" aria-label="Client setup for ${name}">Client setup</a>`
    : '';
  const evidence = research.map(([label, url]) => `\n              <a href="${escape(url)}">${escape(label)}</a>`).join('');
  const relatedLink = related
    ? `\n              <a href="#product-${related[0]}">${escape(related[1])}</a>`
    : '';
  const extraLinks = additionalAssets.map(([label, filename]) =>
    `\n              <a href="${asset(filename)}">${escape(label)}</a>`).join('');
  const options = product.downloads
    ? platforms.map(({ id, name }) => `<span class="platform-label ${id}">${name} </span>`).join('') + 'Downloads and checksums'
    : 'Downloads and checksums';
  const systems = product.downloads ? 'windows mac macos linux' : isPreview(product) ? 'windows linux' : '';
  const search = [name, task, summary, keywords, describe(product), groupTitle, systems].join(' ');

  return `          <article class="product ${id}" aria-labelledby="product-${id}" data-search="${escape(search)}">
            <div class="product-top">
              ${productMark(name)}
              <div class="product-title">
                <h3 id="product-${id}" tabindex="-1"><a href="${site}">${name}</a></h3>
                <p class="version">${product.prerelease ? 'Pre-release' : 'Release'} <a href="${release}">${version}</a>${product.badge}</p>
              </div>
              ${starLink(product)}
            </div>
            <p class="summary">${escape(describe(product))}</p>${warning}
            <div class="product-actions">
              ${actions.join('\n              ')}
            </div>
            <details class="product-options">
              <summary>${options}<span class="visually-hidden"> for ${name}</span></summary>
${renderPackages(product)}
            <div class="product-links">
              <a href="${site}${product.guide ?? ''}">${product.guide ? `${name} gallery` : site === source ? 'Source' : `About ${name}`}</a>${setupLink}${extraLinks}
              ${manual === guide ? '' : `<a href="${manual}">${name} manual</a>`}
              ${site === source ? '' : `<a href="${source}" aria-label="Source for ${name}">Source</a>`}
              <a href="${release}" aria-label="Release notes for ${name} ${version}">Release notes</a>
              <a href="${asset(checksums)}" aria-label="SHA-256 manifest for ${name} ${version}">SHA-256 manifest</a>${evidence}${relatedLink}
            </div>
            </details>
          </article>`;
}

function renderGroup({ id, title, items }) {
  return `        <section class="catalog-group" aria-labelledby="${id}">
          <h2 id="${id}" tabindex="-1">${escape(title)}</h2>
          <div class="products">
${items.map(product => renderProduct(product, title)).join('\n')}
          </div>
        </section>`;
}

function addCatalogSchema(template, catalog) {
  const script = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
  if (!script.test(template)) throw new Error('Missing CollectionPage structured data');
  return template.replace(script, (_, open, contents, close) => {
    const schema = JSON.parse(contents);
    schema.mainEntity = {
      '@type': 'ItemList',
      name: 'Wiz tools',
      numberOfItems: catalog.length,
      itemListElement: catalog.map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': ['buildwiz', 'corewiz'].includes(product.id) ? 'SoftwareSourceCode'
            : product.id === 'loginwiz' ? 'SoftwareApplication'
            : isResource(product) ? 'WebApplication' : 'SoftwareApplication',
          name: product.name,
          description: describe(product),
          url: productUrls(product).site,
          softwareVersion: product.version.slice(1),
          operatingSystem: product.id === 'loginwiz' ? ['Windows x64', 'Linux x64']
            : isPreview(product) ? [...product.processors.map((name) => `Windows 11 ${name}`), 'Linux x64']
            : product.downloads ? platforms.map(({ name }) => name) : undefined,
        },
      })),
    };
    const data = JSON.stringify(schema, null, 2).replaceAll('<', '\\u003c');
    return `${open}\n${data}\n    ${close}`;
  });
}

// GitHub Pages shows 404.html at whatever address was asked for, so every link
// in it starts at the site. The header and footer are the front page's own.
export function renderMissing(template) {
  const block = (name) => {
    const found = template.match(new RegExp(`<!-- wiz:${name} -->([\\s\\S]*?)<!-- /wiz:${name} -->`));
    if (!found) throw new Error(`Missing ${name} block`);
    return found[1].trim()
      .replaceAll(' aria-current="page"', '')
      .replace(/(href|src)="#(?!main")/g, '$1="/StartWiz/#')
      .replace(/(href|src)="\.\//g, '$1="/StartWiz/');
  };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#171916">
  <meta name="robots" content="noindex">
  <title>Page not found | StartWiz</title>
  <link rel="icon" type="image/svg+xml" href="/StartWiz/assets/startwiz.svg">
  ${block('assets')}
  <style>.wiz-missing { background: #171916; } .wiz-missing main a { color: #f7d56f; }</style>
</head>
<body class="wiz-missing">
    ${block('header')}
<main id="main" tabindex="-1">
  <h1>Page not found</h1>
  <p>There is no page at this address. It may have moved.</p>
  <p><a href="/StartWiz/">Go to StartWiz</a></p>
</main>
    ${block('footer')}
</body>
</html>
`;
}

function starCount(count) {
  return `<span aria-hidden="true" class="star-icon">★</span> ${count.toLocaleString('en-US')}`;
}

function starLink({ name, stars }) {
  if (!Number.isSafeInteger(stars) || stars < 0) return '';
  const label = `${name} · ${stars} GitHub star${stars === 1 ? '' : 's'}`;
  return `<a class="star-count" href="https://github.com/BatchRouter/${name}/stargazers" title="${label}" aria-label="${label}">${starCount(stars)}</a>`;
}

function renderPopular(popular, generatedAt) {
  if (!popular.length) return '';
  const stamp = new Date(generatedAt);
  const date = stamp.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  return `<nav class="shell popular" aria-labelledby="trending">
        <div><h2 id="trending">Most starred on GitHub</h2>
          <a href="./catalog.json">Updated <time datetime="${stamp.toISOString()}">${date} UTC</time></a>
        </div>
        <ol>${popular.map(p => `<li><a href="#product-${p.id}">${productMark(p.name)}${p.name}<span>${starCount(p.stars)}<span class="visually-hidden"> stars</span></span></a></li>`).join('')}</ol>
      </nav>`;
}

function storeDownloads(store) {
  const { asset } = productUrls(store);
  const rows = platforms.map(({ id, name }) => {
    const { primary, installers, portable } = store.downloads[id];
    const files = [primary, ...installers.filter(([, file]) => !file.endsWith('.ewz'))];
    if (id === 'linux') files.push(...portable.filter(([, file]) => file.endsWith('.AppImage')));
    const links = files.map(([label, file]) => `<a href="${asset(file)}">${label}</a>`);
    return `<dt>${name}</dt><dd>${links.join(' ')}</dd>`;
  });
  return `<details class="store-downloads">
                  <summary class="primary installer-button">${productMark(store.name)} Download StoreWiz</summary>
                  <p class="installer-platforms">Windows, macOS and Linux, on x64 and ARM64</p>
                  <dl>${rows.join('')}</dl>
                  <a href="${asset(store.checksums)}">StoreWiz SHA-256 manifest</a>
                  <a href="#product-store">Portable packages and other options</a>
                </details>`;
}

export function renderPage(template, { entries = releaseCatalog, stars = new Map(), generatedAt } = {}) {
  const { groups, catalog, previews, resources, popular, store } = directory(entries, stars, Date.parse(generatedAt));
  const { asset, release } = productUrls(store);
  const ownStars = stars.get('StartWiz');
  if (Number.isSafeInteger(ownStars) && ownStars >= 0) {
    template = template.replace('>GitHub</a>', `>GitHub <span class="own-stars">${starCount(ownStars)}<span class="visually-hidden"> stars</span></span></a>`);
  }
  for (const script of ['install.ps1', 'install.sh']) {
    template = template.replaceAll(`<!-- STORE_${script} -->`, asset(script));
  }
  const toolPicker = [
    ...taskGroups,
    { id: 'windows-previews', label: 'Desktop apps' },
    { id: 'developer-resources', label: 'Resources' },
  ].map(({ id, label }) => `              <li><a href="#${id}">${escape(label)}</a></li>`).join('\n');

  const picker = platforms.map(({ id, name }, index) => `              <label class="platform">
                <input type="radio" name="platform" id="platform-${id}" value="${id}"${index === 0 ? ' checked' : ''}>
                <span>${name}</span>
              </label>`).join('\n');

  const hashCommands = platforms.map(({ name, hashCommand }) => (
    `              <div><strong>${name}</strong><code>${escape(hashCommand)}</code></div>`
  )).join('\n');

  const substitutions = [
    ['<!-- STORE_INSTALLER -->', () => storeDownloads(store)],
    ['<!-- STORE_EWZ -->', () => `<a href="${asset('StoreWiz-Setup.ewz')}">Get the .ewz file</a>`],
    ['<!-- INSTALLER_SHA256 -->', () => `<a class="installer-checksums" href="${asset(store.checksums)}">Installer SHA-256</a>`],
    ['<!-- STORE_METADATA -->', () => `<span class="store-meta"><a href="${release}">StoreWiz ${store.version}</a> ${starLink(store)}${store.badge}</span>`],
    ['<!-- POPULAR -->', () => renderPopular(popular, generatedAt)],
    ['<!-- TOOL_PICKER -->', () => toolPicker],
    ['<!-- PLATFORM_PICKER -->', () => picker],
    ['<!-- PRODUCTS -->', () => groups.map(renderGroup).join('\n')],
    ['<!-- WINDOWS_PREVIEWS -->', () => previews.map((product) => renderProduct(product)).join('\n')],
    ['<!-- DEVELOPER_RESOURCES -->', () => resources.map((product) => renderProduct(product)).join('\n')],
    ['<!-- HASH_COMMANDS -->', () => hashCommands],
  ];

  for (const [marker, render] of substitutions) {
    if (!template.includes(marker)) throw new Error(`Missing template marker ${marker}`);
    template = template.replace(marker, render);
  }
  return addCatalogSchema(template, catalog);
}
