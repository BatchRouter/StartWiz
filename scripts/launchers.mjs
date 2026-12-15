import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const targets = ['windows-x64.exe', 'windows-arm64.exe', 'linux-x64', 'linux-arm64', 'macos-x64', 'macos-arm64'];
export const filenames = targets.map(target => 'startwiz-' + target);
const root = new URL('../', import.meta.url);

export async function renderLaunchers(hashes, version) {
  const sources = {};
  for (const ext of ['ps1', 'sh']) {
    const file = 'install.' + ext;
    let source = (await readFile(new URL('src/' + file, root), 'utf8')).replaceAll('\r\n', '\n');
    if (!source.includes('https://github.com/BatchRouter/StartWiz/releases/download/v' + version + "'")) {
      throw new Error('Update the release URL in ' + file);
    }
    for (const name of filenames.filter(n => n.endsWith('.exe') === (ext === 'ps1'))) {
      const pin = '@' + name.slice('startwiz-'.length).replace(/\.exe$/, '') + '@';
      if (source.split(pin).length !== 2 || !source.includes(name)) throw new Error('Missing target ' + name);
      if (hashes) {
        const hash = hashes.get(name);
        if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Missing SHA-256 for ' + name);
        source = source.replace(pin, hash);
      }
    }
    sources[file] = source;
  }
  return sources;
}

export async function launchers(target, version, binaries) {
  let hashes;
  if (binaries) {
    hashes = new Map();
    for (const name of filenames) {
      const data = await readFile(join(binaries, name));
      if (!data.length) throw new Error('Empty binary ' + name);
      hashes.set(name, createHash('sha256').update(data).digest('hex'));
    }
  }
  const sources = await renderLaunchers(hashes, version);
  for (const [name, source] of Object.entries(sources)) {
    await writeFile(new URL(name, target), source);
    if (binaries) await writeFile(join(binaries, name), source);
  }
}
