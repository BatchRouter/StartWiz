import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { onlineReport, standalone } from './standalone.mjs';

const script = await readFile(new URL('../src/report/report.js', import.meta.url), 'utf8');

function report(search, repos, marks = {}) {
  const elements = new Map();
  class Control {
    constructor(textContent, value = '') {
      this.textContent = textContent;
      this.value = value;
    }
    dataset = {};
    classList = { add() {} };
    append() {}
    prepend(child) { this.firstChild = child; }
    add(option) { this.options.push(option); }
    replaceChildren(...options) { this.options = options; }
    setAttribute() {}
    getAttribute() {}
    focus() {}
  }
  function find(selector) {
    if (!elements.has(selector)) elements.set(selector, new Control());
    return elements.get(selector);
  }
  find('#marks').textContent = JSON.stringify(marks);
  const document = {
    querySelector: find, querySelectorAll: () => [], documentElement: new Control(),
    createElement: () => new Control(), createDocumentFragment: () => new Control(),
    addEventListener() {},
  };
  const page = {
    document, Option: Control, URLSearchParams, location: { search }, window: { addEventListener() {} },
    matchMedia: () => ({}), setInterval() {}, fetch: () => new Promise(() => {}),
    history: { replaceState(_, __, query) { page.query = query; } },
  };
  runInNewContext(script + '\nthis.repository = repository; this.render = apply; this.records = () => filtered.map(exportRow);', page);
  const branches = ['open', 'unmerged', 'closed', 'merged', undefined].map((status, i) => ({
    name: 'branch-' + i, status, sha: String(i).repeat(40), prNumber: i === 1 ? undefined : i + 10,
  }));
  page.render({ version: 1, generatedAt: new Date().toISOString(), repos: repos ?? [
    { name: 'ApiWiz', prs: [], branches: branches.slice(2) },
    { name: 'DesignWiz', main: { sha: 'abc' }, dev: { sha: 'def' }, prs: [], branches: branches.slice(0, 2) },
  ] });
  return { page, find, statuses: () => Array.from(page.records(), r => r.Status) };
}

test('Other branches defaults to open PRs and unmerged work, including branches without PRs', () => {
  const { page, find, statuses } = report('?view=other&sort=name');
  assert.deepEqual(statuses(), ['Open PR', 'Unmerged']);
  assert.equal(find('#count').textContent, '2 of 5 branches');
  assert.equal(page.records()[0].PR, '#10');
  assert.equal(page.records()[0]['Compare with main'], 'https://github.com/BatchRouter/DesignWiz/compare/abc...' + '0'.repeat(40));
  assert.equal(page.records()[0]['Compare with dev'], 'https://github.com/BatchRouter/DesignWiz/compare/def...' + '0'.repeat(40));
  assert.equal(page.records()[1].PR, '');
  assert.match(page.query, /state=active/);
});

test('scoped branch counts, closed requests and older snapshots remain accessible by link', () => {
  const { find, page, statuses } = report('?view=other&repo=ApiWiz');
  assert.deepEqual(statuses(), []);
  assert.equal(find('#count').textContent, '0 of 3 branches');
  assert.equal(find('#show-all').hidden, false);
  find('#show-all').onclick();
  assert.deepEqual(statuses(), ['Closed PR', 'Merged', 'Unknown']);
  assert.match(page.query, /repo=ApiWiz&state=all/);
  const shared = report(page.query);
  assert.deepEqual(shared.statuses(), statuses());
  assert.deepEqual(report('?view=other&state=closed&q=%2312').statuses(), ['Closed PR']);
  assert.deepEqual(report('?view=other&state=unknown').statuses(), ['Unknown']);
  assert.deepEqual(report('?view=other&state=merged').statuses(), ['Merged']);
});

test('release scope filters preserve the exact tree result and round trip through CSV and URL state', () => {
  const repos = [
    ['DocsWiz', { paths: ['README.md'], pathScope: 'docs-site' }],
    ['BuildWiz', { paths: ['.github/workflows/build.yml'], pathScope: 'other' }],
    ['OldWiz', { paths: ['README.md'] }],
    ['LargeWiz', {}],
    ['SameWiz', { tree: 'same' }],
    ['MissingWiz', null],
  ].map(([name, extra]) => ({
    name, main: { sha: 'b', tree: 'same' }, dev: { sha: 'c', tree: 'same' }, prs: [], branches: [],
    release: extra && { sha: 'a', tree: 'base', tag: 'v1', ...extra },
  }));
  function records(state) {
    const { page } = report('?view=branches&state=' + encodeURIComponent(state), repos);
    return Array.from(report(page.query, repos).page.records(), row => [row.Repository, row['Release vs main'], row['Release change scope']]);
  }
  assert.deepEqual(records('Docs/site only'), [['DocsWiz', 'Different', 'Docs/site only']]);
  assert.deepEqual(records('Other paths'), [['BuildWiz', 'Different', 'Other paths']]);
  assert.deepEqual(records('Scope unknown'), [['LargeWiz', 'Different', 'Scope unknown'], ['OldWiz', 'Different', 'Scope unknown']]);
  assert.equal(records('Release differs').length, 4);
  assert.deepEqual(records('Release matches'), [['SameWiz', 'Same', '']]);
  assert.deepEqual(records('No release'), [['MissingWiz', 'No release', '']]);
});

test('online and standalone reports only load marks from the bundled assets', async () => {
  const files = (await readdir(new URL('../src/assets/', import.meta.url)))
    .filter(name => name === 'startwiz.svg' || name.endsWith('-mark.svg')).sort();
  for (const [html, inline] of [[await onlineReport(), false], [await standalone({}), true]]) {
    const marks = JSON.parse(html.match(/<script id="marks" type="application\/json">(.*?)<\/script>/)[1]);
    assert.deepEqual(Object.keys(marks).sort(), files);
    const { page } = report('', undefined, marks);
    for (const [name, file] of [['SearchWiz', 'searchwiz-mark.svg'], ['StartWiz', 'startwiz.svg'],
      ['batchrouter.github.io', 'startwiz.svg']]) {
      const icon = page.repository(name).firstChild;
      assert.equal(icon.src, marks[file]);
      if (inline) assert.match(icon.src, /^data:image\/svg\+xml;base64,/);
      else assert.equal(icon.src, '../assets/' + file);
    }
    for (const name of ['UnknownFutureWiz', 'Future-ToolWiz', 'Future.ToolWiz']) {
      const initial = page.repository(name).firstChild;
      assert.equal(initial.className, 'initial');
      assert.equal(initial.textContent, name[0]);
      assert.equal(initial.src, undefined);
    }
  }
});
