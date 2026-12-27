import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setupProducts, stageSetup } from './package-ewz.mjs';

test('releases only the StartWiz setup package', async () => {
  assert.deepEqual(await setupProducts(), ['StartWiz']);
});

test('stages six case-preserved setup entries and gives each product its own package identity', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'startwiz-ewz-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const nativeDir = join(temp, 'native');
  await mkdir(nativeDir);

  const expectedEntries = {
    'windows-x64': 'ZipWiz-Setup.exe',
    'windows-arm64': 'ZipWiz-Setup.exe',
    'linux-x64': 'ZipWiz-Setup',
    'linux-arm64': 'ZipWiz-Setup',
    'macos-x64': 'ZipWiz-Setup.app',
    'macos-arm64': 'ZipWiz-Setup.app',
  };
  for (const target of Object.keys(expectedEntries)) {
    const suffix = target.startsWith('windows-') ? '.exe' : '';
    await writeFile(join(nativeDir, `startwiz-setup-${target}${suffix}`), target);
  }

  const stagingDir = join(temp, 'zipwiz');
  const recipe = await stageSetup('ZipWiz', '0.2.11', nativeDir, stagingDir);
  assert.deepEqual(recipe, {
    id: 'com.batchrouter.startwiz.setup.zipwiz', name: 'ZipWiz Setup', version: '0.2.11', mode: 'run',
    sources: Object.entries(expectedEntries).map(([target, entry]) => ({ target, root: target, entry })),
  });
  for (const { target, root, entry } of recipe.sources) {
    const notices = join(stagingDir, root, 'notices');
    const path = join(stagingDir, root, entry);
    const executable = entry.endsWith('.app') ? join(path, 'Contents', 'MacOS', 'ZipWiz-Setup') : path;
    assert.equal(await readFile(executable, 'utf8'), target);
    assert.match(await readFile(join(stagingDir, root, 'LICENSE'), 'utf8'), /Apache License/);
    assert.deepEqual((await readdir(notices)).sort(), [
      'DesignWiz-LICENSE.txt',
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
      assert.match(plist, /<key>CFBundleExecutable<\/key>\s*<string>ZipWiz-Setup<\/string>/);
      assert.match(plist, /<key>CFBundlePackageType<\/key>\s*<string>APPL<\/string>/);
    }
  }

  const pickerDir = join(temp, 'release');
  await mkdir(pickerDir);
  for (const target of Object.keys(expectedEntries)) {
    const suffix = target.startsWith('windows-') ? '.exe' : '';
    await writeFile(join(pickerDir, `startwiz-${target}${suffix}`), `cli-${target}`);
  }
  const stage = join(temp, 'startwiz');
  const picker = await stageSetup('StartWiz', '0.2.11', nativeDir, stage, pickerDir);
  for (const { target, root } of picker.sources) {
    const command = join(stage, root, target.startsWith('windows-') ? 'ewz-cli.exe' : 'ewz-cli');
    assert.equal(await readFile(command, 'utf8'), `cli-${target}`);
    if (process.platform !== 'win32') assert.equal((await stat(command)).mode & 0o111, 0o111);
  }
  await rm(join(pickerDir, 'startwiz-linux-x64'));
  await assert.rejects(stageSetup('StartWiz', '0.2.11', nativeDir, join(temp, 'incomplete'), pickerDir), { code: 'ENOENT' });
  assert.equal(picker.id, 'com.batchrouter.startwiz.setup');
  assert.equal(picker.sources[0].entry, 'StartWiz-Setup.exe');
});
