import { platforms, products, scriptFor } from '../src/products.mjs';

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
              <h4>${platform.name}</h4>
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

function renderProduct(product) {
  const { id, name, version, task, summary, keywords, icon, clientSetup, checksums, related, research = [] } = product;
  const { source, site, manual, release, asset } = productUrls(product);
  const glyph = icon
    ? `<img class="glyph" src="./assets/${escape(icon)}" alt="" width="48" height="48">`
    : '<span class="glyph" aria-hidden="true"></span>';
  const setupLink = clientSetup
    ? `\n              <a href="${escape(clientSetup)}" aria-label="Client setup for ${name}">Client setup</a>`
    : '';
  const evidence = research.map(([label, url]) => `\n              <a href="${escape(url)}">${escape(label)}</a>`).join('');
  const relatedLink = related
    ? `\n              <a href="#product-${related[0]}">${escape(related[1])}</a>`
    : '';

  return `          <article class="product ${id}" aria-labelledby="product-${id}" data-search="${escape([name, task, summary, keywords].join(' '))}">
            <div class="product-top">
              ${glyph}
              <div class="product-title">
                <h3 id="product-${id}" tabindex="-1">${name}</h3>
                <p class="version">Release ${version}</p>
              </div>
            </div>
            <p class="summary">${escape(summary)}</p>
${platforms.map((platform) => renderPlatform(product, platform, asset)).join('\n')}
            <div class="product-links">
              <a href="${site}">About ${name}</a>${setupLink}
              <a href="${manual}">${name} manual</a>
              <a href="${source}" aria-label="Source for ${name}">Source</a>
              <a href="${release}" aria-label="Release notes for ${name} ${version}">Release notes</a>
              <a href="${asset(checksums)}" aria-label="SHA-256 manifest for ${name} ${version}">SHA-256 manifest</a>${evidence}${relatedLink}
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
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'SoftwareApplication',
          name: product.name,
          description: product.summary,
          url: productUrls(product).site,
          softwareVersion: product.version.slice(1),
          operatingSystem: platforms.map(({ name }) => name),
        },
      })),
    };
    const data = JSON.stringify(schema, null, 2).replaceAll('<', '\\u003c');
    return `${open}\n${data}\n    ${close}`;
  });
}

export function renderPage(template) {
  const toolPicker = products.map(({ id, name, task }) => (
    `              <li><a href="#product-${id}"><strong>${escape(name)}</strong><span>${escape(task)}</span></a></li>`
  )).join('\n');

  const picker = platforms.map(({ id, name }, index) => `              <label class="platform">
                <input type="radio" name="platform" id="platform-${id}" value="${id}"${index === 0 ? ' checked' : ''}>
                <span>${name}</span>
              </label>`).join('\n');

  const hashCommands = platforms.map(({ name, hashCommand }) => (
    `              <div><strong>${name}</strong><code>${escape(hashCommand)}</code></div>`
  )).join('\n');

  const substitutions = [
    ['<!-- TOOL_PICKER -->', () => toolPicker],
    ['<!-- PLATFORM_PICKER -->', () => picker],
    ['<!-- PRODUCTS -->', () => products.map(renderProduct).join('\n')],
    ['<!-- HASH_COMMANDS -->', () => hashCommands],
  ];

  for (const [marker, render] of substitutions) {
    if (!template.includes(marker)) throw new Error(`Missing template marker ${marker}`);
    template = template.replace(marker, render);
  }
  return addCatalogSchema(template);
}
