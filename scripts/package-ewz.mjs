import { execFileSync } from 'node:child_process';
import { chmod, copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const targets = [
  'windows-x64', 'windows-arm64', 'linux-x64', 'linux-arm64', 'macos-x64', 'macos-arm64',
];

// Each product publishes its own setup from its own releases; StartWiz ships only its own.
export async function setupProducts() {
  return ['StartWiz'];
}

export async function stageSetup(product, version, nativeDir, stagingDir, pickerDir) {
  if (!/^[A-Za-z][A-Za-z0-9]*Wiz$/.test(product)) {
    throw new Error(`Invalid setup product name: ${product}`);
  }
  const setup = `${product}-Setup`;
  const id = product === 'StartWiz'
    ? 'com.batchrouter.startwiz.setup'
    : `com.batchrouter.startwiz.setup.${product.toLowerCase()}`;
  const sources = [];

  for (const target of targets) {
    const root = join(stagingDir, target);
    const windows = target.startsWith('windows-');
    const mac = target.startsWith('macos-');
    const suffix = windows ? '.exe' : '';
    const entry = mac ? `${setup}.app` : `${setup}${suffix}`;
    const executableDir = mac ? join(root, entry, 'Contents', 'MacOS') : root;
    const executable = join(executableDir, `${setup}${suffix}`);

    await mkdir(executableDir, { recursive: true });
    await copyFile(join(nativeDir, `startwiz-setup-${target}${suffix}`), executable);
    await chmod(executable, 0o755);
    // ExeWiz resolves the terminal entry beside the desktop entry, including
    // beside the .app on macOS. Leave the app bundle itself intact.
    if (product === 'StartWiz') {
      const command = join(root, `ewz-cli${suffix}`);
      await copyFile(join(pickerDir, `startwiz-${target}${suffix}`), command);
      await chmod(command, 0o755);
    }
    await copyFile(new URL('../LICENSE', import.meta.url), join(root, 'LICENSE'));
    await cp(new URL('../desktop/notices/', import.meta.url), join(root, 'notices'), { recursive: true });
    if (mac) {
      await writeFile(join(executableDir, '..', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>${setup}</string>
  <key>CFBundleIdentifier</key>
  <string>${id}</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>${product} Setup</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${version}</string>
  <key>CFBundleVersion</key>
  <string>${version}</string>
</dict>
</plist>
`);
    }
    sources.push({ target, root: target, entry });
  }

  return { id, name: `${product} Setup`, version, mode: 'run', sources };
}

async function packageSetups(ewiz, nativeDir, releaseDir) {
  if (!ewiz || !nativeDir || !releaseDir) {
    throw new Error('Usage: node scripts/package-ewz.mjs <ewiz executable> <native binaries> <release directory>');
  }
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
  await mkdir(releaseDir, { recursive: true });

  for (const product of await setupProducts()) {
    const stagingDir = await mkdtemp(join(tmpdir(), 'startwiz-ewz-'));
    try {
      const recipe = await stageSetup(product, version, nativeDir, stagingDir, releaseDir);
      const recipeFile = join(stagingDir, 'recipe.json');
      await writeFile(recipeFile, JSON.stringify(recipe, null, 2));
      const output = resolve(releaseDir, `${product}-Setup.ewz`);
      execFileSync(ewiz, ['pack', recipeFile, '-o', output, '--test'], { stdio: 'inherit' });
    } finally {
      await rm(stagingDir, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await packageSetups(...process.argv.slice(2));
}
