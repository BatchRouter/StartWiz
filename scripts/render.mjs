import { platforms, products, scriptFor } from '../src/products.mjs';

const escape = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function productUrls({ name, version }) {
  const source = `https://github.com/BatchRouter/${name}`;
  return {
    source,
    site: `https://batchrouter.github.io/${name}/`,
    release: `${source}/releases/tag/${version}`,
    asset: (filename) => `${source}/releases/download/${version}/${filename}`,
  };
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
  const platformRequirements = requirements
    ? `\n              <p class="requirements">${escape(requirements)}</p>`
    : '';
  const scriptOption = script ? `
                  <dt>Install script</dt>
                  <dd>
                    <p>${link([`Download ${script.file}`, script.file])} and <a href="#verify">verify its hash</a>. Then run it from your downloads folder.</p>
                    <code>${escape(script.command)}</code>
                  </dd>` : '';

  return `            <div class="platform-download ${platform.id}">
              <h4>${platform.name}</h4>
              ${link(primary, true)}${platformRequirements}
              <details class="options">
                <summary>More download options<span class="visually-hidden"> for ${product.name} on ${platform.name}</span></summary>
                <dl class="alt-downloads">
                  ${group('Other installers', installers)}
                  ${group('Portable', portable)}${scriptOption}
                </dl>
              </details>
            </div>`;
}

function renderProduct(product) {
  const { id, name, version, summary, checksums } = product;
  const { source, site, release, asset } = productUrls(product);

  return `          <article class="product ${id}" aria-labelledby="product-${id}">
            <div class="product-top">
              <span class="glyph" aria-hidden="true"></span>
              <span class="version">${version}</span>
            </div>
            <h3 id="product-${id}">${name}</h3>
            <p class="summary">${escape(summary)}</p>
${platforms.map((platform) => renderPlatform(product, platform, asset)).join('\n')}
            <div class="product-links">
              <a href="${site}" aria-label="${name} product site">Product site</a>
              <a href="${source}" aria-label="Source for ${name}">Source</a>
              <a href="${release}" aria-label="Release notes for ${name} ${version}">Release notes</a>
              <a href="${asset(checksums)}" aria-label="SHA-256 manifest for ${name} ${version}">SHA-256</a>
            </div>
          </article>`;
}

export function renderPage(template) {
  const picker = platforms.map(({ id, name }, index) => `              <label class="platform">
                <input type="radio" name="platform" id="platform-${id}" value="${id}"${index === 0 ? ' checked' : ''}>
                <span>${name}</span>
              </label>`).join('\n');

  const hashCommands = platforms.map(({ name, hashCommand }) => (
    `              <div><strong>${name}</strong><code>${escape(hashCommand)}</code></div>`
  )).join('\n');

  const substitutions = [
    ['<!-- PLATFORM_PICKER -->', () => picker],
    ['<!-- PRODUCTS -->', () => products.map(renderProduct).join('\n')],
    ['<!-- HASH_COMMANDS -->', () => hashCommands],
  ];

  for (const [marker, render] of substitutions) {
    if (!template.includes(marker)) throw new Error(`Missing template marker ${marker}`);
    template = template.replace(marker, render);
  }
  return template;
}
