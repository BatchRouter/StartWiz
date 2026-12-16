import { developerResources, platforms, products, releaseCatalog, scriptFor, windowsPreviews } from '../src/products.mjs';

const escape = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function productUrls({ name, version }) {
  const source = `https://github.com/BatchRouter/${name}`;
  return {
    source,
    site: `https://batchrouter.github.io/${name}/`,
    manual: `https://batchrouter.github.io/DocWiz/${name.toLowerCase()}/`,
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
  const scoopOption = scoop ? `
                  <dt>Scoop</dt>
                  <dd>
                    <p>Requires ${escape(scoop.architecture)} and <a href="https://scoop.sh/">Scoop</a>.</p>
                    ${scoop.scope ? `<p>${escape(scoop.scope)}</p>` : ''}
                    ${renderCommand(product, platform, 'scoop', 'Scoop', `scoop install https://raw.githubusercontent.com/BatchRouter/StartWiz/main/bucket/${scoop.package}.json`)}
                  </dd>` : '';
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

function productMark(name, size = 48) {
  return `<img class="glyph" src="./assets/${escape(name.toLowerCase())}-mark.svg" alt="" width="${size}" height="${size}">`;
}

function renderExeWiz(product, installerAsset) {
  const { name, prerelease } = product;
  const offlineSystems = ['CopyWiz', 'ZipWiz', 'McpWiz'].includes(name)
    ? 'Windows, Linux and macOS on x64 or ARM64.'
    : 'Windows and Linux on x64. macOS on Intel or Apple silicon.';
  return `            <div class="exewiz-download">
              <a class="primary" href="${installerAsset(`${name}-Setup.ewz`)}" aria-label="Install ${name} with ExeWiz (.ewz)">Install with ExeWiz (.ewz)</a>
              <a class="primary offline-download" href="${installerAsset(`${name}.ewz`)}" aria-label="Download ${name} offline app (.ewz)">Download offline app (.ewz)</a>
              <p class="preview-requirements">${prerelease ? 'Requires Windows 11 x64.' : offlineSystems}</p>
              ${name === 'ShellWiz' ? '<p>The offline app opens a standalone preview.</p>' : ''}
              <div class="exewiz-links">
                <a href="#installer-help">Installer requirements</a>
                <a href="${installerAsset('SHA256SUMS')}" aria-label="SHA-256 for ${name} .ewz files">.ewz SHA-256</a>
              </div>
            </div>`;
}

function renderLaunch({ command, terminal }) {
  return `            <div class="launch-commands">
              <p>Desktop <code>${escape(command)} desktop</code></p>
              <p>Terminal <code>${escape(command)} ${escape(terminal)}</code></p>
            </div>`;
}

function renderProduct(product, installerAsset) {
  const { id, name, version, task, summary, keywords, clientSetup, checksums, related, launch, research = [], additionalAssets = [] } = product;
  const { source, site, manual, release, asset } = productUrls(product);
  const glyph = productMark(name);
  const setupLink = clientSetup
    ? `\n              <a href="${escape(clientSetup)}" aria-label="Client setup for ${name}">Client setup</a>`
    : '';
  const evidence = research.map(([label, url]) => `\n              <a href="${escape(url)}">${escape(label)}</a>`).join('');
  const relatedLink = related
    ? `\n              <a href="#product-${related[0]}">${escape(related[1])}</a>`
    : '';
  const extraLinks = additionalAssets.map(([label, filename]) =>
    `\n              <a href="${asset(filename)}">${escape(label)}</a>`).join('');

  return `          <article class="product ${id}" aria-labelledby="product-${id}" data-search="${escape([name, task, summary, keywords, launch?.command].join(' '))}">
            <div class="product-top">
              ${glyph}
              <div class="product-title">
                <h3 id="product-${id}" tabindex="-1">${name}</h3>
                <p class="version">Release ${version}</p>
              </div>
            </div>
            <p class="summary">${escape(summary)}</p>
${renderExeWiz(product, installerAsset)}
${platforms.map((platform) => renderPlatform(product, platform, asset)).join('\n')}
${launch ? renderLaunch(launch) : ''}
            <div class="product-links">
              <a href="${site}">About ${name}</a>${setupLink}${extraLinks}
              <a href="${manual}">${name} manual</a>
              <a href="${source}" aria-label="Source for ${name}">Source</a>
              <a href="${release}" aria-label="Release notes for ${name} ${version}">Release notes</a>
              <a href="${asset(checksums)}" aria-label="SHA-256 manifest for ${name} ${version}">SHA-256 manifest</a>${evidence}${relatedLink}
            </div>
          </article>`;
}

function renderArtifact(product, installerAsset) {
  const { id, name, version, summary, keywords, assets, prerelease, checksums, guide = '' } = product;
  const { source, site, manual, release, asset } = productUrls(product);
  const links = assets.map(([label, filename], index) =>
    `              <a${index === 0 ? ' class="primary"' : ''} href="${asset(filename)}" aria-label="${escape(`Download ${name} ${label}`)}">${escape(label)}</a>`);
  const manualLink = `\n              <a href="${manual}">${name} manual</a>`;

  return `          <article class="product ${id}" aria-labelledby="product-${id}" data-search="${escape([name, summary, keywords].join(' '))}">
            <div class="product-top">
              ${productMark(name)}
              <div class="product-title">
              <h3 id="product-${id}" tabindex="-1">${name}</h3>
              <p class="version">${prerelease ? 'Pre-release' : 'Release'} ${version}</p>
              </div>
            </div>
            <p class="summary">${escape(summary)}</p>
${installerAsset ? renderExeWiz(product, installerAsset) : ''}
            <div class="artifact-downloads">
${links.join('\n')}
            </div>
            <div class="product-links">
              <a href="${site}${guide}">${name} ${guide ? 'gallery' : 'website'}</a>${manualLink}
              <a href="${source}" aria-label="Source for ${name}">Source</a>
              <a href="${release}" aria-label="Release notes for ${name} ${version}">Release notes</a>
              <a href="${asset(checksums)}" aria-label="SHA-256 manifest for ${name} ${version}">SHA-256 manifest</a>
            </div>
          </article>`;
}

function addCatalogSchema(template) {
  const script = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
  if (!script.test(template)) throw new Error('Missing CollectionPage structured data');
  return template.replace(script, (_, open, contents, close) => {
    const schema = JSON.parse(contents);
    schema.mainEntity = {
      '@type': 'ItemList',
      name: 'Wiz tools',
      numberOfItems: releaseCatalog.length,
      itemListElement: releaseCatalog.map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': developerResources.includes(product) && !product.operatingSystems ? 'WebApplication' : 'SoftwareApplication',
          name: product.name,
          description: product.summary,
          url: productUrls(product).site,
          softwareVersion: product.version.slice(1),
          operatingSystem: product.operatingSystems ?? (windowsPreviews.includes(product) ? ['Windows 11 x64']
            : product.downloads ? platforms.map(({ name }) => name) : undefined),
        },
      })),
    };
    const data = JSON.stringify(schema, null, 2).replaceAll('<', '\\u003c');
    return `${open}\n${data}\n    ${close}`;
  });
}

export function renderPage(template, version) {
  const { asset: installerAsset } = productUrls({ name: 'StartWiz', version: `v${version}` });
  const toolPicker = [...products, ...windowsPreviews].map(({ id, name, task, prerelease }) => (
    `              <li><a href="#product-${id}">${productMark(name, 32)}<div><strong>${escape(name)}</strong>${prerelease ? '<small>Preview</small>' : ''}<span>${escape(task)}</span></div></a></li>`
  )).join('\n');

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
    ['<!-- TOOL_PICKER -->', () => toolPicker],
    ['<!-- PLATFORM_PICKER -->', () => picker],
    ['<!-- PRODUCTS -->', () => products.map((product) => renderProduct(product, installerAsset)).join('\n')],
    ['<!-- WINDOWS_PREVIEWS -->', () => windowsPreviews.map((product) => renderArtifact(product, installerAsset)).join('\n')],
    ['<!-- DEVELOPER_RESOURCES -->', () => developerResources.map((product) => renderArtifact(product)).join('\n')],
    ['<!-- HASH_COMMANDS -->', () => hashCommands],
  ];

  for (const [marker, render] of substitutions) {
    if (!template.includes(marker)) throw new Error(`Missing template marker ${marker}`);
    template = template.replace(marker, render);
  }
  return addCatalogSchema(template);
}
