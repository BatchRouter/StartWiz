import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { releaseCatalog } from '../src/products.mjs';
import { collect } from './report.mjs';
import { resolveCatalog } from './github-catalog.mjs';
import { releaseFeed } from './release-feed.mjs';
import { renderPage } from './render.mjs';

// The previous Pages deployment sets a floor even when GitHub is between releases.
export async function publishedVersions(request = fetch) {
  const response = await request('https://batchrouter.github.io/StartWiz/catalog.json', {
    signal: AbortSignal.timeout(20_000), redirect: 'error', cache: 'no-store',
  });
  if (response.status === 404) return {}; // First deployment.
  if (!response.ok) throw new Error('Cannot read previous catalog: HTTP ' + response.status);
  const previous = await response.json();
  if (previous.schema !== 1 || !Array.isArray(previous.tools)) throw new Error('Invalid public catalog');
  return Object.fromEntries(previous.tools.map(tool => [tool.name, tool.version]));
}

export async function publishCatalog(report, releasesByName, previousVersions) {
  const stars = new Map(report.repos.map(repo => [repo.name, repo.stars]));
  for (const { name } of [...releaseCatalog, { name: 'StartWiz' }]) {
    if (!releasesByName.has(name) || !Number.isSafeInteger(stars.get(name)) || stars.get(name) < 0) {
      throw new Error('Incomplete GitHub snapshot for ' + name);
    }
  }
  const { generatedAt } = report;
  const entries = await resolveCatalog(releaseCatalog, {
    releasesByName, previousVersions, asOf: Date.parse(generatedAt),
  });
  const tools = entries.map(({ name, version, prerelease, publishedAt, firstPublishedAt }) => ({
    name, version, stars: stars.get(name), preview: Boolean(prerelease), publishedAt, firstPublishedAt,
  }));
  const feed = releaseFeed(entries, generatedAt);
  const template = await readFile('src/index.html', 'utf8');
  const html = renderPage(template, { entries, stars, generatedAt });
  await mkdir('dist/report', { recursive: true });
  await Promise.all([
    writeFile('dist/index.html', html),
    writeFile('dist/releases.atom', feed),
    writeFile('dist/catalog.json', JSON.stringify({ schema: 1, generatedAt, tools }) + '\n'),
    writeFile('dist/report/data.json', JSON.stringify(report) + '\n'),
  ]);
  console.log('Verified ' + entries.length + ' releases. Published metadata for ' + report.repos.length + ' repositories.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const releasesByName = new Map();
  const previous = await publishedVersions();
  await publishCatalog(await collect({ releasesByName }), releasesByName, previous);
}
