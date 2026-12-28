import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { archivedProducts as products, scriptFor, windowsPreviews } from '../src/products.mjs';

const releaseRoot = 'https://github.com/BatchRouter';
const pinsFile = new URL('../terminal/catalog-pins.json', import.meta.url);
const rustFile = new URL('../terminal/src/installer_catalog.rs', import.meta.url);
// These publish without GitHub's release lock, so that releases stay quick. The pinned digests
// still cover the file StartWiz downloads, but not what an install script downloads after that.
const unlockedReleases = ['ExeWiz', 'TaskWiz', 'TermWiz'];
const [mode, ...names] = process.argv.slice(2);
if (!['--check', '--refresh', '--generate'].includes(mode) || (mode !== '--refresh' && names.length)) {
  throw new Error('Use --check to verify, --generate to render from checked pins, or --refresh [Product ...] to read published digests.');
}

const targets = [
  ['windows', 'x86_64', 'x64', 'x86_64-pc-windows-msvc'],
  ['windows', 'aarch64', 'arm64', 'aarch64-pc-windows-msvc'],
  ['macos', 'x86_64', 'intel', 'x86_64-apple-darwin'],
  ['macos', 'aarch64', 'apple-silicon', 'aarch64-apple-darwin'],
  ['linux', 'x86_64', 'x64', 'x86_64-unknown-linux-gnu'],
  ['linux', 'aarch64', 'arm64', 'aarch64-unknown-linux-gnu'],
];

function downloadable(product, platform, filename) {
  const { primary, installers = [], portable = [] } = product.downloads[platform];
  if ([primary, ...installers, ...portable].some(([, name]) => name === filename)) {
    return filename;
  }
  throw new Error(`${product.name} is missing the catalog asset ${filename} for ${platform}`);
}

function stableRecipe(product, [os, arch, label, target]) {
  const { name, version } = product;
  const lower = name.toLowerCase();
  const arm64 = arch === 'aarch64';
  const windows = os === 'windows';

  let payload;
  let kind;
  let detail = '';
  if (name === 'CopyWiz') {
    payload = windows ? `copywiz-windows-${label}.zip`
      : os === 'linux' ? `copywiz-linux-${label}.tar.gz` : 'copywiz-macos-universal.tar.gz';
  } else if (name === 'ZipWiz') {
    payload = windows ? `zipwiz-windows-${label}-setup.exe`
      : os === 'macos' ? `zipwiz-macos-${label}.dmg` : `zipwiz-linux-${label}.tar.gz`;
    if (windows) kind = 'Setup';
  } else if (name === 'SpaceWiz') {
    payload = windows ? `spacewiz-windows-${label}-setup.exe`
      : os === 'linux' ? `spacewiz-${target}.tar.gz` : `spacewiz-macos-${label}.dmg`;
  } else if (name === 'SearchWiz') {
    payload = windows ? `searchwiz-windows-${label}-setup.exe`
      : os === 'linux' ? `searchwiz-linux-${label}.tar.gz` : `searchwiz-macos-${label}.dmg`;
  } else if (['SortWiz', 'StoreWiz', 'BootWiz', 'TermWiz', 'NoteWiz'].includes(name)) {
    payload = windows ? `${lower}-windows-${label}-setup.exe` : `${lower}-${os}-${label}.tar.gz`;
    if (windows) kind = 'Setup';
  } else if (name === 'ExeWiz') {
    const cpu = arm64 ? 'arm64' : 'x64';
    payload = `ExeWiz-${version.slice(1)}-${os}-${cpu}${windows ? '-setup.exe' : '.tar.gz'}`;
    if (windows) kind = 'Setup';
  } else {
    payload = `${lower}-${version.slice(1)}-${target}.${windows ? 'zip' : 'tar.gz'}`;
    if (windows && name === 'McpWiz') {
      kind = 'Portable';
      detail = 'mcpwiz.exe';
    }
  }

  downloadable(product, os, payload);
  if (kind) return { os, arch, kind, file: payload, detail, payload };

  const script = scriptFor(product, os);
  if (!script) throw new Error(`${name} has no installer for ${os}`);
  const versionFlag = windows ? (product.windowsVersionFlag ?? '-Version') : (product.unixVersionFlag ?? '--version');
  return {
    os, arch, kind: windows ? 'PowerShell' : 'Shell',
    file: script.file, detail: versionFlag, payload,
  };
}

const catalog = [
  ...products.map((product) => ({
    ...product,
    recipes: targets.map((target) => stableRecipe(product, target)).filter(Boolean),
  })),
  ...windowsPreviews.map((product) => ({
    ...product,
    recipes: targets.flatMap(([os, arch, label]) => {
      // ShellWiz replaces a desktop session. Only FileWiz and KeyWiz ship a per-user Linux installer.
      if (os === 'linux' && arch === 'x86_64' && ['FileWiz', 'KeyWiz'].includes(product.name)) {
        const payload = `${product.name}-linux-x64.tar.gz`;
        for (const file of ['install.sh', payload]) {
          if (!product.assets.some(([, name]) => name === file)) throw new Error(`${product.name} is missing ${file}`);
        }
        return [{ os, arch, kind: 'Shell', detail: '--version', file: 'install.sh', payload }];
      }
      if (os !== 'windows') return [];
      const file = `${product.name}-windows-${label}.zip`;
      if (!product.assets.some(([, name]) => name === file)) return [];
      return [{ os, arch, kind: 'Portable', detail: `${product.name}.exe`, file, payload: file }];
    }),
  })),
];

function collectRequired(product) {
  return [...new Set(product.recipes.flatMap(({ file, payload }) => [file, payload]))].sort();
}

async function fetchChecked(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`${response.status} while reading ${url}`);
  return response;
}

async function refresh(product) {
  const { name, version, checksums } = product;
  const headers = process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {};
  const base = `${releaseRoot}/${name}/releases/download/${version}`;
  const response = await fetchChecked(`https://api.github.com/repos/BatchRouter/${name}/releases/tags/${version}`, headers);
  const release = await response.json();
  if (release.tag_name !== version || release.draft || release.prerelease !== Boolean(product.prerelease)) {
    throw new Error(`${name} ${version} has unexpected release metadata`);
  }
  // An install script checks its download against the list in the same release, so that list
  // must not change either. The tools in unlockedReleases are the exception.
  if (!release.immutable && !unlockedReleases.includes(name)) throw new Error(`${name} ${version} is not an immutable release`);
  const assets = new Map(release.assets.map((asset) => [asset.name, asset]));
  const manifest = Buffer.from(await (await fetchChecked(`${base}/${checksums}`)).arrayBuffer());
  const manifestDigest = createHash('sha256').update(manifest).digest('hex');
  if (assets.get(checksums)?.digest !== `sha256:${manifestDigest}`) {
    throw new Error(`${name} release metadata and the downloaded manifest disagree`);
  }
  const hashes = new Map();
  for (const line of manifest.toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) [ *]([a-zA-Z0-9_.-]+)$/i.exec(line);
    if (!match || hashes.has(match[2])) throw new Error(`Invalid or duplicate manifest entry for ${name}`);
    hashes.set(match[2], match[1].toLowerCase());
  }
  const files = Object.fromEntries(collectRequired(product).map((file) => {
    const asset = assets.get(file);
    const sha256 = hashes.get(file);
    if (!sha256 || asset?.digest !== `sha256:${sha256}` || asset.browser_download_url !== `${base}/${file}`
      || !Number.isSafeInteger(asset.size) || asset.size <= 0) {
      throw new Error(`${name} ${version} cannot verify ${file}`);
    }
    return [file, { sha256, size: asset.size }];
  }));
  console.log(`Matched ${name} ${version} to ${Object.keys(files).length} published assets`);
  return [name, { version, files }];
}

// What the Windows installer does after a successful install; see Launch in installer.rs.
function launchLiteral(product) {
  const launch = product.windowsLaunch;
  if (!launch) return 'Launch::None';
  if (launch.kind === 'gui') return 'Launch::Gui';
  if (launch.kind === 'cli' && /^[a-z][a-z0-9-]*$/.test(launch.command ?? '')) {
    const legacy = launch.legacyDir ? `Some(${JSON.stringify(launch.legacyDir)})` : 'None';
    return `Launch::Cli { command: ${JSON.stringify(launch.command)}, legacy_dir: ${legacy} }`;
  }
  throw new Error(`${product.name} has an invalid windowsLaunch.`);
}

function rust(pins) {
  const result = ['// Generated from the StartWiz web catalog and release pins by scripts/terminal-catalog.mjs.',
    '#[rustfmt::skip]', 'static RELEASES: &[Release] = &['];
  const literal = (text) => JSON.stringify(text);
  if (Object.keys(pins).length !== catalog.length) throw new Error('Release pins and web catalog have different counts.');
  for (const product of catalog) {
    const pin = pins[product.name];
    if (pin?.version !== product.version) throw new Error(`Refresh release pins for ${product.name} ${product.version}`);
    const required = collectRequired(product);
    if (JSON.stringify(Object.keys(pin.files).sort()) !== JSON.stringify(required)) {
      throw new Error(`Release pins for ${product.name} differ from its installable assets.`);
    }
    for (const file of required) {
      const { sha256, size } = pin.files[file];
      if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size <= 0) {
        throw new Error(`Invalid pin for ${product.name}/${file}`);
      }
    }
    // The picker shows the blurb on one row beside a checkbox, so it must stay short.
    if (typeof product.blurb !== 'string' || !product.blurb || product.blurb.length > 40) {
      throw new Error(`${product.name} needs a picker blurb of at most 40 characters.`);
    }
    result.push('    Release {', `        id: ${literal(product.name.toLowerCase())},`,
      `        name: ${literal(product.name)},`, `        blurb: ${literal(product.blurb)},`,
      `        summary: ${literal(product.summary)},`,
      `        repository: ${literal(`${releaseRoot}/${product.name}`)},`,
      `        version: ${literal(product.version)},`, `        preview: ${Boolean(product.prerelease)},`,
      `        launch: ${launchLiteral(product)},`,
      '        recipes: &[');
    for (const { os, arch, kind, detail, file } of product.recipes) {
      const { sha256, size } = pin.files[file];
      const method = kind === 'Setup' ? 'Method::Setup' : `Method::${kind}(${literal(detail)})`;
      result.push(`            Recipe::new(${literal(os)}, ${literal(arch)}, ${method}, ${literal(file)}, ${size}, ${literal(sha256)}),`);
    }
    result.push('        ],', '    },');
  }
  return [...result, '];', ''].join('\n');
}

if (mode === '--refresh') {
  const selected = names.length ? catalog.filter(({ name }) => names.includes(name)) : catalog;
  if (names.length && selected.length !== names.length) throw new Error('Unknown or repeated product in --refresh');
  const existing = names.length ? JSON.parse(await readFile(pinsFile, 'utf8')) : {};
  const refreshed = new Map(await Promise.all(selected.map(refresh)));
  const pins = Object.fromEntries(catalog.map(({ name }) => [name, refreshed.get(name) ?? existing[name]]));
  const source = rust(pins);
  await writeFile(pinsFile, JSON.stringify(pins, null, 2) + '\n');
  await writeFile(rustFile, source);
} else {
  const pins = JSON.parse(await readFile(pinsFile, 'utf8'));
  const source = rust(pins);
  if (mode === '--generate') await writeFile(rustFile, source);
  else if (source !== (await readFile(rustFile, 'utf8')).replaceAll('\r\n', '\n')) {
    throw new Error('The Rust terminal catalog has drifted. Refresh it from the official releases.');
  }
  console.log(`Checked ${catalog.length} releases against the web catalog`);
}
