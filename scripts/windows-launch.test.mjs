import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { archivedProducts as products, windowsPreviews } from '../src/products.mjs';

const rust = await readFile(new URL('../terminal/src/installer_catalog.rs', import.meta.url), 'utf8');

test('only the PowerShell-installed and portable command-line tools are put on PATH', () => {
  const launches = Object.fromEntries(
    products.filter((product) => product.windowsLaunch).map((product) => [product.name, product.windowsLaunch]),
  );
  assert.deepEqual(launches, {
    McpWiz: { kind: 'cli', command: 'mcpwiz', legacyDir: 'McpWiz' },
    DiskWiz: { kind: 'cli', command: 'diskwiz' },
    ApiWiz: { kind: 'cli', command: 'apiwiz' },
    GrepWiz: { kind: 'cli', command: 'grepwiz' },
    HashWiz: { kind: 'cli', command: 'hashwiz' },
    WatchWiz: { kind: 'cli', command: 'watchwiz' },
    BenchWiz: { kind: 'cli', command: 'benchwiz' },
    TaskWiz: { kind: 'cli', command: 'taskwiz' },
  });
  for (const { name, windowsLaunch } of products.filter((product) => product.windowsLaunch?.kind === 'cli')) {
    assert.equal(windowsLaunch.command, name.toLowerCase());
  }
});

test('the portable desktop previews get a Start menu shortcut', () => {
  assert.deepEqual(windowsPreviews.map(({ name, windowsLaunch }) => [name, windowsLaunch.kind]), [
    ['ShellWiz', 'gui'], ['FileWiz', 'gui'], ['KeyWiz', 'gui'],
  ]);
});

test('the generated Rust catalog carries the same launch data', () => {
  const launches = [...rust.matchAll(/name: "(\w+)",[\s\S]*?launch: (.*),\n/g)].map(([, name, launch]) => [name, launch]);
  assert.equal(launches.length, products.length + windowsPreviews.length);
  const byName = new Map(launches);
  assert.equal(byName.get('McpWiz'), 'Launch::Cli { command: "mcpwiz", legacy_dir: Some("McpWiz") }');
  assert.equal(byName.get('GrepWiz'), 'Launch::Cli { command: "grepwiz", legacy_dir: None }');
  for (const name of ['ShellWiz', 'FileWiz', 'KeyWiz']) assert.equal(byName.get(name), 'Launch::Gui');
  for (const name of ['SpaceWiz', 'SearchWiz', 'CopyWiz', 'ZipWiz', 'TermWiz', 'NoteWiz']) assert.equal(byName.get(name), 'Launch::None');
});
