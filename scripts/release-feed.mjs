import { releaseCatalog } from '../src/products.mjs';
import { publicationTime, versionParts } from './github-catalog.mjs';
import { escape, productUrls } from './render.mjs';

const site = 'https://batchrouter.github.io/StartWiz/';
const feed = site + 'releases.atom';

// Only the verified directory contributes entries. GitHub descriptions, release
// URLs and report text never become feed markup or link destinations.
export function releaseFeed(entries, generatedAt) {
  const asOf = publicationTime(generatedAt);
  const releases = [];
  const seen = new Set();
  for (const { name, version, publishedAt, prerelease, summary } of entries) {
    if (!releaseCatalog.some(product => product.name === name) || !versionParts(version) || seen.has(name)) {
      throw new Error('Invalid or duplicate release feed product');
    }
    seen.add(name);
    const time = publicationTime(publishedAt);
    if (!(time <= asOf)) continue;
    // Reject characters XML 1.0 cannot represent, even with character references.
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/u.test(summary)) {
      throw new Error('Invalid XML text for ' + name);
    }
    const { release } = productUrls({ name, version });
    const date = new Date(time).toISOString();
    const title = name + ' ' + version + (prerelease ? ' (preview)' : '');
    releases.push({ date, name, xml: `  <entry>
    <id>${release}</id>
    <title>${escape(title)}</title>
    <link rel="alternate" type="text/html" href="${release}"/>
    <published>${date}</published>
    <updated>${date}</updated>
    <summary type="text">${escape(summary)}</summary>
  </entry>` });
  }
  if (!releases.length) throw new Error('No dated releases for the Wiz feed');
  // A routine refresh or a change in star counts must not look like a release.
  releases.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'en'));
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
  <id>${feed}</id>
  <title>Wiz releases</title>
  <subtitle>Current verified releases in the StartWiz directory</subtitle>
  <author><name>BatchRouter</name><uri>https://batchrouter.com/</uri></author>
  <link rel="self" type="application/atom+xml" href="${feed}"/>
  <link rel="alternate" type="text/html" href="${site}"/>
  <updated>${releases[0].date}</updated>
${releases.map(item => item.xml).join('\n')}
</feed>
`;
}
