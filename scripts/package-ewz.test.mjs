import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setupProducts, stageSetup } from './package-ewz.mjs';
import { products, windowsPreviews } from '../src/products.mjs';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));

test('makes one setup package for StartWiz and each installable product', async () => {
  assert.deepEqual(await setupProducts(), ['StartWiz', ...[...products, ...windowsPreviews].map(({ name }) => name)]);
});

test('stages six case-preserved setup entries and gives each product its own package identity', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'startwiz-ewz-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const nativeDir = join(temp, 'native');
  await mkdir(nativeDir);

  const expectedEntries = {
    'windows-x64': 'TaskWiz-Setup.exe',
    'windows-arm64': 'TaskWiz-Setup.exe',
    'linux-x64': 'TaskWiz-Setup',
    'linux-arm64': 'TaskWiz-Setup',
    'macos-x64': 'TaskWiz-Setup.app',
    'macos-arm64': 'TaskWiz-Setup.app',
  };
  for (const target of Object.keys(expectedEntries)) {
    const suffix = target.startsWith('windows-') ? '.exe' : '';
    await writeFile(join(nativeDir, `startwiz-setup-${target}${suffix}`), target);
  }

  const stagingDir = join(temp, 'taskwiz');
  const recipe = await stageSetup('TaskWiz', version, nativeDir, stagingDir);
  assert.deepEqual(recipe, {
    id: 'com.batchrouter.startwiz.setup.taskwiz', name: 'TaskWiz Setup', version, mode: 'run',
    sources: Object.entries(expectedEntries).map(([target, entry]) => ({ target, root: target, entry })),
  });
  for (const { target, root, entry } of recipe.sources) {
    const notices = join(stagingDir, root, 'notices');
    const path = join(stagingDir, root, entry);
    const executable = entry.endsWith('.app') ? join(path, 'Contents', 'MacOS', 'TaskWiz-Setup') : path;
    assert.equal(await readFile(executable, 'utf8'), target);
    assert.match(await readFile(join(stagingDir, root, 'LICENSE'), 'utf8'), /Apache License/);
    assert.deepEqual((await readdir(notices)).sort(), [
      'CoreWiz-LICENSE.txt',
      'Emoji-Icon-Font-LICENSE.txt',
      'Hack-Regular-LICENSE.txt',
      'Inter-LICENSE.txt',
      'Noto-Emoji-OFL.txt',
      'THIRD-PARTY-NOTICES.txt',
      'Ubuntu-Light-UFL.txt',
      'Wiz-UI-NOTICE.txt',
    ]);
    assert.match(
      await readFile(join(notices, 'Inter-LICENSE.txt'), 'utf8'),
      /The Inter Project Authors/,
    );
    assert.match(
      await readFile(join(notices, 'Wiz-UI-NOTICE.txt'), 'utf8'),
      /SpaceWiz contributors/,
    );
    if (process.platform !== 'win32') {
      assert.equal((await stat(executable)).mode & 0o111, 0o111);
    }
    if (entry.endsWith('.app')) {
      const plist = await readFile(join(path, 'Contents', 'Info.plist'), 'utf8');
      assert.match(plist, /<key>CFBundleExecutable<\/key>\s*<string>TaskWiz-Setup<\/string>/);
      assert.match(plist, /<key>CFBundlePackageType<\/key>\s*<string>APPL<\/string>/);
      assert.match(plist, /<key>CFBundleIconFile<\/key>\s*<string>startwiz.icns<\/string>/);
      const icon = await readFile(join(path, 'Contents', 'Resources', 'startwiz.icns'));
      assert.equal(icon.toString('ascii', 0, 4), 'icns');
      assert.equal(icon.readUInt32BE(4), icon.length);
    }
  }

  const picker = await stageSetup('StartWiz', version, nativeDir, join(temp, 'startwiz'));
  assert.equal(picker.id, 'com.batchrouter.startwiz.setup');
  assert.equal(picker.sources[0].entry, 'StartWiz-Setup.exe');
});
