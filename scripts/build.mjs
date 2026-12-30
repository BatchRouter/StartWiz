import { onlineReport } from './standalone.mjs';
import { launchers } from './launchers.mjs';
import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderMissing, renderPage } from './render.mjs';

const source = new URL('../src/', import.meta.url);
const target = new URL('../dist/', import.meta.url);
const template = await readFile(new URL('index.html', source), 'utf8');
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

await mkdir(new URL('report/', target), { recursive: true });
await Promise.all([
  writeFile(new URL('index.html', target), renderPage(template)),
  writeFile(new URL('404.html', target), renderMissing(template)),
  copyFile(new URL('styles.css', source), new URL('styles.css', target)),
  copyFile(new URL('platform.js', source), new URL('platform.js', target)),
  copyFile(new URL('catalog.js', source), new URL('catalog.js', target)),
  copyFile(new URL('sitemap.xml', source), new URL('sitemap.xml', target)),
  writeFile(new URL('report/index.html', target), await onlineReport()),
  ...['report.css', 'report.js'].map(file =>
    copyFile(new URL('report/' + file, source), new URL('report/' + file, target))),
  cp(new URL('assets/', source), new URL('assets/', target), { recursive: true }),
  copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', target)),
]);

await launchers(target, version, process.env.STARTWIZ_BINARIES);
