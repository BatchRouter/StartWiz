import { developerResources, platforms, products, scriptFor, windowsPreviews } from '../src/products.mjs';

const escape = (value) => value.replace(/[&<>"']/g, (character) => ({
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
  TermWiz: 'Run PowerShell, WSL, Bash and other shells in tabs and split panes.',
  StoreWiz: 'Find an app, install it with one click and keep it up to date.',
};

const describe = ({ name, summary }) => sentences[name] ?? summary;

const taskGroups = [
  { id: 'find', label: 'Find files', title: 'Find files and track changes', ids: ['search', 'grep', 'watch'] },
  { id: 'protect', label: 'Organize files', title: 'Copy, archive, verify and sort files', ids: ['copy', 'zip', 'hash', 'sort'] },
  { id: 'storage', label: 'Drives & performance', title: 'Manage drives and check performance', ids: ['space', 'disk', 'boot', 'task', 'bench'] },
  { id: 'integrate', label: 'Developer tools', title: 'Work with terminals, APIs and assistants', ids: ['term', 'api', 'mcp'] },
  { id: 'install-tools', label: 'Install apps', title: 'Install and run apps', ids: ['store', 'exe'] },
];

const tools = new Map(products.map((product) => [product.id, product]));
const orderedTools = taskGroups.flatMap(({ ids }) => ids.map((id) => tools.get(id)));
if (orderedTools.includes(undefined) || new Set(orderedTools).size !== products.length
    || orderedTools.length !== products.length) {
  throw new Error('Each StartWiz tool must appear in exactly one task group');
}
const catalog = [...orderedTools, ...windowsPreviews, ...developerResources];

export function productUrls({ name, version, manual, site, downloads }) {
  const source = `https://github.com/BatchRouter/${name}`;
  const docs = `https://batchrouter.github.io/DocWiz/${name.toLowerCase()}/`;
  return {
    source,
    site: site ?? `https://batchrouter.github.io/${name}/`,
    manual: manual ?? docs,
    guide: downloads ? docs : manual ?? docs,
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
                  <dt>Scoop</dt>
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
  const packages = windowsPreviews.includes(product) ? assets : assets.slice(1);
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
  const isResource = developerResources.includes(product);
  const guideLink = id === 'loginwiz'
    ? `<a class="guide" href="${guide}">Read the recovery notes</a>`
    : `<a class="guide" href="${guide}" aria-label="Guide for ${name}">Guide</a>`;
  let download = `<a class="primary" href="${release}" aria-label="Download ${name} from its GitHub releases">Download ${name}</a>`;
  if (isResource) {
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
    ? platforms.map(({ id, name }) => `<span class="platform-label ${id}">${name} </span>`).join('') + 'packages &amp; source'
    : 'Packages &amp; source';
  const search = [name, task, summary, keywords, describe(product), groupTitle].join(' ');

  return `          <article class="product ${id}" aria-labelledby="product-${id}" data-search="${escape(search)}">
            <div class="product-top">
              ${productMark(name)}
              <div class="product-title">
                <h3 id="product-${id}" tabindex="-1"><a href="${site}">${name}</a></h3>
                <p class="version">${product.prerelease ? 'Pre-release' : 'Release'} ${version}</p>
              </div>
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

function renderGroup({ id, title, ids }) {
  return `        <section class="catalog-group" aria-labelledby="${id}">
          <h2 id="${id}" tabindex="-1">${escape(title)}</h2>
          <div class="products">
${ids.map((productId) => renderProduct(tools.get(productId), title)).join('\n')}
          </div>
        </section>`;
}

function addCatalogSchema(template) {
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
            : developerResources.includes(product) ? 'WebApplication' : 'SoftwareApplication',
          name: product.name,
          description: describe(product),
          url: productUrls(product).site,
          softwareVersion: product.version.slice(1),
          operatingSystem: product.id === 'loginwiz' ? ['Windows x64', 'Linux x64']
            : windowsPreviews.includes(product) ? [...product.processors.map((name) => `Windows 11 ${name}`), 'Linux x64']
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

function renderStartWizDownloads(version, asset) {
  const downloads = [
    ['Windows picker', 'startwiz-windows-x64.exe', 'startwiz-windows-arm64.exe'],
    ['macOS picker', 'startwiz-macos-x64', 'startwiz-macos-arm64'],
    ['Linux picker', 'startwiz-linux-x64', 'startwiz-linux-arm64'],
    ['Linux AppImage', 'startwiz-linux-x64.AppImage', 'startwiz-linux-arm64.AppImage'],
  ];
  const rows = downloads.map(([label, intel, arm]) => `                  <dt>${label}</dt>
                  <dd><a href="${asset(intel)}" aria-label="${label} for x64">x64</a>
                    <a href="${asset(arm)}" aria-label="${label} for ARM64">${label === 'macOS picker' ? 'Apple silicon' : 'ARM64'}</a></dd>`);
  return `              <details class="startwiz-downloads">
                <summary>StartWiz v${version} · Standalone downloads</summary>
                <dl>
${rows.join('\n')}
                  <dt>Launch scripts</dt>
                  <dd><a href="${asset('install.ps1')}">PowerShell</a>
                    <a href="${asset('install.sh')}">Linux and macOS</a></dd>
                  <dt>Release files</dt>
                  <dd><a href="${asset(`startwiz-v${version}.tar.gz`)}">Website archive</a>
                    <a href="https://github.com/BatchRouter/StartWiz/releases/tag/v${version}">Release notes</a></dd>
                </dl>
              </details>`;
}

export function renderPage(template, version) {
  const { asset: installerAsset } = productUrls({ name: 'StartWiz', version: `v${version}` });
  const toolPicker = [
    ...taskGroups,
    { id: 'windows-previews', label: 'Desktop previews' },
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
    ['<!-- UNIVERSAL_INSTALLER -->', () => `                <a class="primary installer-button" href="${installerAsset('StartWiz-Setup.ewz')}">Download universal installer (.ewz)</a>`],
    ['<!-- INSTALLER_SHA256 -->', () => `              <a class="installer-checksums" href="${installerAsset('SHA256SUMS')}">Installer SHA-256</a>`],
    ['<!-- STARTWIZ_DOWNLOADS -->', () => renderStartWizDownloads(version, installerAsset)],
    ['<!-- TOOL_PICKER -->', () => toolPicker],
    ['<!-- PLATFORM_PICKER -->', () => picker],
    ['<!-- PRODUCTS -->', () => taskGroups.map(renderGroup).join('\n')],
    ['<!-- WINDOWS_PREVIEWS -->', () => windowsPreviews.map((product) => renderProduct(product)).join('\n')],
    ['<!-- DEVELOPER_RESOURCES -->', () => developerResources.map((product) => renderProduct(product)).join('\n')],
    ['<!-- HASH_COMMANDS -->', () => hashCommands],
  ];

  for (const [marker, render] of substitutions) {
    if (!template.includes(marker)) throw new Error(`Missing template marker ${marker}`);
    template = template.replace(marker, render);
  }
  return addCatalogSchema(template);
}
