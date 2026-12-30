import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collect } from './report.mjs';

const project = {
  name: 'StartWiz', full_name: 'BatchRouter/StartWiz', visibility: 'public',
  private: false, archived: false, stargazers_count: 0, default_branch: 'dev',
};
const route = '/repos/BatchRouter/StartWiz';
const pull = {
  number: 1, title: 'Only this public title', state: 'closed',
  body: 'Contents are not included', user: { login: 'author' },
  base: { ref: 'dev', repo: project }, head: { ref: 'topic', sha: 'abc' },
  created_at: '2026-01-01T10:00:00Z', updated_at: '2026-01-01T11:00:00Z',
  merged_at: '2026-01-01T11:00:00Z', closed_at: '2026-01-01T11:00:00Z',
};

function snapshot(routes) {
  return collect({ token: 'test-token', async request(url, options) {
    const { origin, pathname, searchParams } = new URL(url);
    assert.equal(origin, 'https://api.github.com');
    if (pathname === '/graphql') assert.equal(JSON.parse(options.body).variables.name, 'StartWiz');
    const page = Number(searchParams.get('page') ?? 1);
    const value = routes[pathname];
    if (value === undefined) return new Response(null, { status: 400 });
    const data = typeof value === 'function' ? value(page) : value;
    return data instanceof Response ? data : Response.json(data);
  } });
}

const fixture = {
  '/orgs/BatchRouter/repos': [project], [route]: project,
  [route + '/branches']: [], [route + '/pulls']: [], [route + '/releases']: [],
};

test('paginates public repos, branches, PRs and releases and compares dev to main', async () => {
  const snapshotData = await snapshot({
    ...fixture,
    '/orgs/BatchRouter/repos': page => page === 1 ? [
      { ...project, private: true }, { ...project, archived: true }, { ...project, visibility: 'internal' },
      ...Array(97).fill({ ...project, name: 'Other', full_name: 'BatchRouter/Other' }),
    ] : [project],
    [route + '/branches']: page => page === 1
      ? Array.from({ length: 100 }, (_, i) => ({ name: 'topic/' + i, commit: { sha: 't' + i } }))
      : [{ name: 'main', commit: { sha: 'a' } }, { name: 'dev', commit: { sha: 'b' } }],
    [route + '/commits/a']: { sha: 'a', commit: { tree: { sha: 'same' } } },
    [route + '/commits/b']: { sha: 'b', commit: { tree: { sha: 'same' } } },
    [route + '/compare/a...b']: { ahead_by: 0, behind_by: 2 },
    [route + '/pulls']: page => page === 1
      ? Array.from({ length: 100 }, (_, i) => ({
          ...pull, number: 1 + i, head: { ref: 'topic/' + i, sha: 't' + i, repo: project },
        }))
      : [{ ...pull, number: 101, state: 'open', merged_at: null, closed_at: null, draft: true }],
    '/graphql': { data: { repository: { visibility: 'PUBLIC', pullRequest: {
      reviewDecision: 'REVIEW_REQUIRED', mergeStateStatus: 'BLOCKED', updatedAt: pull.updated_at,
      commits: { nodes: [{ commit: { statusCheckRollup: { state: 'PENDING' } } }] },
    } } } },
    [route + '/releases']: page => page === 1
      ? Array(100).fill({ draft: true, tag_name: 'draft' })
      : [
        { published_at: '2026-01-01', tag_name: 'old', assets: [] },
        { published_at: '2026-01-03', tag_name: 'new', prerelease: true, assets: [{}, {}] },
      ],
    [route + '/commits/refs%2Ftags%2Fnew']: { sha: 'a', commit: { tree: { sha: 'same' } } },
  });
  assert.equal(snapshotData.version, 1);
  assert.equal(snapshotData.repos.length, 1);
  const [repo] = snapshotData.repos;
  assert.equal(repo.stars, 0);
  assert.equal(repo.main.tree, repo.dev.tree);
  assert.deepEqual([repo.ahead, repo.behind], [0, 2]);
  assert.equal(repo.branches.length, 100);
  assert.ok(repo.branches.every((branch, i) => branch.status === 'merged' && branch.prNumber === i + 1));
  assert.equal(repo.prs.length, 101);
  assert.equal(repo.prs[0].state, 'merged');
  const pending = repo.prs.at(-1);
  assert.deepEqual([pending.state, pending.checks, pending.review, pending.mergeState, pending.draft],
    ['open', 'PENDING', 'REVIEW_REQUIRED', 'BLOCKED', true]);
  assert.deepEqual(repo.release, {
    tag: 'new', preview: true, publishedAt: '2026-01-03', assets: 2, sha: 'a', tree: 'same',
  });
  assert.doesNotMatch(JSON.stringify(snapshotData), /test-token|Contents are not included/);
});

test('missing branches and releases stay unknown, REST provides check status when GraphQL is inaccessible', async () => {
  const open = { ...pull, state: 'open', merged_at: null, closed_at: null };
  const { repos: [repo] } = await snapshot({
    ...fixture, [route + '/pulls']: [open], '/graphql': new Response(null, { status: 403 }),
    [route + '/pulls/1']: { ...open, mergeable: false, mergeable_state: 'dirty' },
    [route + '/commits/abc/status']: { total_count: 0, state: 'pending' },
    [route + '/commits/abc/check-runs']: { total_count: 1, check_runs: [{ status: 'completed', conclusion: 'failure' }] },
  });
  assert.deepEqual([repo.main, repo.dev, repo.ahead, repo.behind, repo.release], Array(5).fill(null));
  assert.deepEqual([repo.prs[0].checks, repo.prs[0].mergeState, repo.prs[0].review], ['FAILURE', 'CONFLICTING', null]);
});

test('a failed inventory, a changed visibility or a failing page prevents publication', async () => {
  await assert.rejects(snapshot({ ...fixture, '/orgs/BatchRouter/repos': [] }), /Missing StartWiz/);
  await assert.rejects(snapshot({ ...fixture, [route]: { ...project, private: true } }), /visibility/);
  await assert.rejects(snapshot({ ...fixture, [route + '/pulls']: new Response(null, { status: 403 }) }), /HTTP 403/);
});
test('only includes changed paths for complete comparisons rooted at the tag', async () => {
  for (const [behind, count, expected] of [[0, 1, ['README.md']], [1, 1, undefined], [0, 300, undefined]]) {
    const { repos: [repo] } = await snapshot({
      ...fixture,
      [route + '/branches']: [{ name: 'main', commit: { sha: 'b' } }],
      [route + '/commits/b']: { sha: 'b', commit: { tree: { sha: 'tip' } } },
      [route + '/releases']: [{ published_at: '2026-01-03', tag_name: 'v1', assets: [] }],
      [route + '/commits/refs%2Ftags%2Fv1']: { sha: 'a', commit: { tree: { sha: 'base' } } },
      [route + '/compare/a...b']: { behind_by: behind, files: Array(count).fill({ filename: 'README.md', patch: 'omit this' }) },
    });
    assert.deepEqual(repo.release.paths, expected);
    assert.ok(!JSON.stringify(repo).includes('omit this'));
  }
});

const branch = (name, sha) => ({ name, commit: { sha } });
const commit = sha => ({ sha, commit: { tree: { sha: 'tree-' + sha } } });
const twoBranches = {
  [route + '/commits/d']: commit('d'),
  [route + '/commits/m']: commit('m'),
};

test('PR state follows the current local tip and manual merges take precedence over a closed PR', async () => {
  const local = (ref, sha) => ({ ref, sha, repo: project });
  const { repos: [repo] } = await snapshot({
    ...fixture, [route + '/commits/d']: commit('d'), [route + '/commits/s']: commit('s'),
    [route + '/branches']: [
      branch('dev', 'd'), branch('squashed', 's'), branch('open', 'o'), branch('closed', 'c'),
      branch('reused', 'r'), branch('fork', 'f'), branch('manual', 'm'), branch('alias', 'd'),
      branch('stacked', 'j'), branch('to-dev', 's'), branch('main', 's'),
    ],
    [route + '/pulls']: [
      { ...pull, number: 1, head: local('squashed', 's') },
      { ...pull, number: 2, head: local('open', 'o'), state: 'open', merged_at: null, closed_at: null },
      { ...pull, number: 3, head: local('closed', 'c'), merged_at: null },
      { ...pull, number: 4, head: local('reused', 'old') },
      { ...pull, number: 5, head: { ref: 'fork', sha: 'f', repo: { private: false, full_name: 'Other/StartWiz' } } },
      { ...pull, number: 6, head: local('manual', 'm'), merged_at: null },
      { ...pull, number: 7, head: local('reused', 'previous'), merged_at: null },
      { ...pull, number: 8, head: local('stacked', 'j'), base: { ref: 'staging', repo: project } },
      { ...pull, number: 9, head: local('to-dev', 's'), state: 'open', merged_at: null, closed_at: null },
    ],
    '/graphql': { data: { repository: { visibility: 'PUBLIC', pullRequest: {
      reviewDecision: null, mergeStateStatus: 'CLEAN', updatedAt: pull.updated_at,
      commits: { nodes: [] },
    } } } },
    [route + '/compare/s...d']: { ahead_by: 1, behind_by: 0 },
    [route + '/compare/j...d']: { behind_by: 1 },
    [route + '/compare/c...d']: { behind_by: 1 },
    [route + '/compare/r...d']: { behind_by: 2 },
    [route + '/compare/f...d']: { behind_by: 1 },
    [route + '/compare/m...d']: { behind_by: 0, files: [{ patch: 'omit this' }] },
  });
  assert.deepEqual(repo.branches.map(b => [b.name, b.status, b.prNumber]), [
    ['squashed', 'merged', 1], ['open', 'open', 2], ['closed', 'closed', 3],
    ['reused', 'unmerged', undefined], ['fork', 'unmerged', undefined],
    ['manual', 'merged', 6], ['alias', 'merged', undefined],
    ['stacked', 'unmerged', undefined], ['to-dev', 'open', 9],
  ]);
  assert.doesNotMatch(JSON.stringify(repo), /omit this|Other\/StartWiz|previous/);
});

test('checks both diverged branches and keeps incomplete comparisons unknown', async () => {
  const { repos: [repo] } = await snapshot({
    ...fixture, ...twoBranches,
    [route + '/branches']: [
      branch('main', 'm'), branch('dev', 'd'), branch('in-dev', 'a'), branch('in-main', 'b'),
      branch('unmerged', 'c'), branch('unavailable', 'e'), branch('partial', 'f'),
    ],
    [route + '/compare/m...d']: { ahead_by: 2, behind_by: 1 },
    [route + '/compare/a...m']: { behind_by: 1 },
    [route + '/compare/a...d']: { behind_by: 0 },
    [route + '/compare/b...m']: { behind_by: 0 },
    [route + '/compare/c...m']: { behind_by: 1 },
    [route + '/compare/c...d']: { behind_by: 1 },
    [route + '/compare/e...m']: new Response(null, { status: 404 }),
    [route + '/compare/e...d']: { behind_by: 1 },
    [route + '/compare/f...m']: { behind_by: 1 },
    [route + '/compare/f...d']: {},
  });
  assert.deepEqual(repo.branches.map(b => b.status), ['merged', 'merged', 'unmerged', 'unknown', 'unknown']);
});

test('limits ancestry requests per snapshot and reuses a comparison for identical tips', async () => {
  let calls = 0;
  const topics = Array.from({ length: 70 }, (_, i) => branch('topic/' + i, 't' + i));
  const { repos: [repo] } = await snapshot({
    ...fixture, ...twoBranches,
    [route + '/branches']: [branch('main', 'm'), branch('dev', 'd'), ...topics, branch('same', 't0')],
    [route + '/compare/m...d']: { ahead_by: 2, behind_by: 0 },
    ...Object.fromEntries(topics.map(({ commit }) => [route + '/compare/' + commit.sha + '...d', () => {
      calls++;
      return { behind_by: 1 };
    }])),
  });
  assert.equal(calls, 64);
  assert.equal(repo.branches.filter(b => b.status === 'unknown').length, 6);
  assert.equal(repo.branches.at(-1).status, 'unmerged');
});

test('release path scope requires complete comparisons and checks both names of a rename', async () => {
  const file = (filename, status = 'modified') => ({ filename, status, patch: 'omit this' });
  const readme = file('README.md');
  for (const [files, expected, behind = 0] of [
    [[readme, file('docs/releases/1.2.3.md', 'added'), file('site/assets/mark.svg', 'removed'), file('docs/index.html')], 'docs-site'],
    [[{ ...file('README.md', 'renamed'), previous_filename: 'docs/guide.md' }], 'docs-site'],
    [[{ ...file('README.md', 'renamed'), previous_filename: 'src/main.rs' }], 'other'],
    [[file('README.md', 'renamed')], undefined],
    [[file('README.md', 'unknown')], undefined],
    [[null], undefined], [[], undefined], [[readme], undefined, 1],
    [Array(300).fill(readme), undefined],
    ...['.github/workflows/pages.yml', 'packaging/app.toml', 'docs/build.py', 'site/install.sh',
      'site/app.js', 'src/main.rs', 'Cargo.lock', 'bucket/app.json', 'unknown.md', 'docs/../README.md']
      .map(path => [[readme, file(path)], 'other']),
  ]) {
    const { repos: [repo] } = await snapshot({
      ...fixture,
      [route + '/branches']: [branch('main', 'b')],
      [route + '/commits/b']: commit('b'),
      [route + '/releases']: [{ published_at: '2026-01-03', tag_name: 'v1', assets: [] }],
      [route + '/commits/refs%2Ftags%2Fv1']: commit('a'),
      [route + '/compare/a...b']: { behind_by: behind, files },
    });
    assert.equal(repo.release.pathScope, expected);
    assert.ok(!JSON.stringify(repo).includes('omit this'));
  }
});
