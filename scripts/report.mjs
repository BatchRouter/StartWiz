import { pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

const owner = 'BatchRouter';
const pageSize = 100;
const openStatus = `query($name: String!, $number: Int!) {
  repository(owner: "BatchRouter", name: $name) {
    visibility
    pullRequest(number: $number) {
      updatedAt reviewDecision mergeStateStatus
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    }
  }
}`;

function github(token, request) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'StartWiz-report' };
  if (token) headers.Authorization = 'Bearer ' + token;
  return async (path, { body, optional = [] } = {}) => {
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await request('https://api.github.com/' + path, {
          headers, method: body ? 'POST' : 'GET', body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000), redirect: 'error',
        });
      } catch {
        if (attempt === 2) throw new Error('GitHub API request failed');
        await pause(1000 * (attempt + 1));
        continue;
      }
      if (response.ok) return response.json();
      if (optional.includes(response.status) && response.headers.get('x-ratelimit-remaining') !== '0') return null;
      const delay = Number(response.headers.get('retry-after') || (attempt + 1) * 2);
      if (attempt >= 2 || !(response.status >= 500 || response.status === 429 || response.headers.has('retry-after'))
          || delay > 60) throw new Error('GitHub API returned HTTP ' + response.status);
      await pause(delay * 1000);
    }
  };
}

async function pages(api, path) {
  const items = [];
  for (let page = 1; ; page++) {
    const rows = await api(path + (path.includes('?') ? '&' : '?') + 'per_page=' + pageSize + '&page=' + page);
    if (!Array.isArray(rows)) throw new Error('Expected a list from GitHub');
    items.push(...rows);
    if (rows.length < pageSize) return items;
  }
}

function publicRepo(repo) {
  return repo.visibility === 'public' && repo.private === false && repo.archived === false
    && repo.full_name === owner + '/' + repo.name
    && (/^[A-Za-z0-9._-]+Wiz$/i.test(repo.name) || repo.name === 'batchrouter.github.io');
}

async function openDetails(api, name, pr) {
  const result = await api('graphql', {
    body: { query: openStatus, variables: { name, number: pr.number } },
    optional: [401, 403],
  });
  const repo = result?.data?.repository;
  const details = repo?.pullRequest;
  if (repo?.visibility === 'PUBLIC' && details?.updatedAt === pr.updated_at && !result.errors?.length) {
    return {
      checks: details.commits.nodes[0]?.commit.statusCheckRollup?.state ?? null,
      review: details.reviewDecision,
      mergeState: details.mergeStateStatus,
    };
  }
  // Some GitHub Actions installations restrict GraphQL outside their own repo.
  // REST exposes mergeability but has no equivalent for reviewDecision.
  const path = 'repos/' + owner + '/' + name;
  const current = await api(path + '/pulls/' + pr.number, { optional: [403, 404] });
  if (current?.updated_at !== pr.updated_at || current.head.sha !== pr.head.sha) return {};
  const sha = current.head.sha;
  const checks = await api(path + '/commits/' + sha + '/check-runs?per_page=100', { optional: [403, 404] });
  const status = await api(path + '/commits/' + sha + '/status?per_page=1', { optional: [403, 404] });
  let state = null;
  if (checks && status && checks.total_count === checks.check_runs.length) {
    const runs = checks.check_runs;
    if (['failure', 'error'].includes(status.state) || runs.some(run => run.status === 'completed'
      && !['success', 'neutral', 'skipped'].includes(run.conclusion))) state = 'FAILURE';
    else if (runs.some(run => run.status !== 'completed') || (status.total_count && status.state === 'pending')) state = 'PENDING';
    else if (runs.length || status.total_count) state = 'SUCCESS';
  }
  return { checks: state, mergeState: current.mergeable === false ? 'CONFLICTING' : current.mergeable_state?.toUpperCase() };
}

async function pullRequests(api, name, path, refs) {
  const pulls = await pages(api, path + '/pulls?state=all&sort=created&direction=asc');
  const prs = [];
  const tips = new Map(refs.map(ref => [ref.name, ref.commit.sha]));
  const matches = new Map();
  const priority = { closed: 1, merged: 2, open: 3 };
  for (const pr of pulls) {
    if (pr.base.repo.full_name !== owner + '/' + name || pr.base.repo.private !== false) {
      throw new Error('Unexpected pull request source');
    }
    const state = pr.merged_at ? 'merged' : pr.state;
    const details = state === 'open' ? await openDetails(api, name, pr) : {};
    // A fork can use the same name, and a local name can be reused after a PR.
    const head = pr.head;
    const intoTrunk = ['main', 'dev'].includes(pr.base.ref);
    if ((state !== 'merged' || intoTrunk)
        && head.repo?.full_name === owner + '/' + name && head.repo.private === false
        && tips.get(head.ref) === head.sha) {
      const previous = matches.get(head.ref);
      if (!previous || priority[state] >= priority[previous.state]) {
        matches.set(head.ref, { number: pr.number, state });
      }
    }
    prs.push({
      number: pr.number, title: pr.title, state, author: pr.user?.login ?? null,
      base: pr.base.ref, head: pr.head.ref, updatedAt: pr.updated_at, createdAt: pr.created_at,
      mergedAt: pr.merged_at, closedAt: pr.closed_at, draft: Boolean(pr.draft),
      checks: details.checks ?? null, review: details.review ?? null, mergeState: details.mergeState ?? null,
    });
  }
  if (new Set(prs.map(pr => pr.number)).size !== prs.length) throw new Error('Inconsistent pull request pages');
  return { prs, matches };
}

async function otherBranches(api, path, refs, matches, { main, dev, ahead, behind }, budget) {
  // If one branch already contains the other, only its history needs checking.
  const targets = [main, dev].filter(Boolean).map(branch => branch.sha);
  if (ahead === 0) targets.pop();
  else if (behind === 0) targets.shift();

  async function ancestry(sha) {
    let unknown = !targets.length;
    for (const target of targets) {
      if (!budget.remaining) return 'unknown';
      budget.remaining--;
      // A...B reports commits unique to A in behind_by. Zero means B includes A.
      const diff = await api(path + '/compare/' + sha + '...' + target + '?per_page=1', { optional: [403, 404, 422] });
      if (diff?.behind_by === 0) return 'merged';
      if (!(diff?.behind_by > 0)) unknown = true;
    }
    return unknown ? 'unknown' : 'unmerged';
  }

  const checked = new Map();
  const branches = [];
  for (const { name, commit: { sha } } of refs) {
    if (name === 'main' || name === 'dev') continue;
    const pr = matches.get(name);
    // A branch integrated into main can still have an open PR into dev.
    let status = pr?.state;
    if (!status || status === 'closed') {
      if (sha === main?.sha || sha === dev?.sha) checked.set(sha, 'merged');
      if (!checked.has(sha)) checked.set(sha, await ancestry(sha));
      const result = checked.get(sha);
      if (result === 'merged' || !status) status = result;
    }
    branches.push({ name, sha, status, ...(pr && { prNumber: pr.number }) });
  }
  return branches;
}

async function releaseInfo(api, path, releasesByName, name) {
  const releases = await pages(api, path + '/releases');
  releasesByName?.set(name, releases.filter(row => !row.draft && row.published_at));
  const latest = releases.filter(r => !r.draft && r.published_at)
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))[0];
  if (!latest) return null;
  const tag = latest.tag_name;
  const commit = await api(path + '/commits/' + encodeURIComponent('refs/tags/' + tag), { optional: [404, 422] });
  return {
    tag, preview: latest.prerelease, publishedAt: latest.published_at, assets: latest.assets.length,
    sha: commit?.sha ?? null, tree: commit?.commit.tree.sha ?? null,
  };
}

// A path hint describes the comparison, never the contents of a built package.
// Keep the allowlist narrow. Scripts, build inputs and unfamiliar layouts need review.
function docsOrSite(path) {
  return /^(?:README|CONTRIBUTING|SECURITY|CHANGELOG|CODE_OF_CONDUCT)\.md$/.test(path)
    || /^docs\/(?:releases\/)?[a-zA-Z0-9._-]+\.md$/.test(path)
    || /^(?:docs|site)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9._-]+\.(?:html|css|svg|png|webp|jpg)$/.test(path);
}

function releaseChanges(diff) {
  const files = diff?.files;
  // GitHub compares from the merge base and returns at most 300 files on page one.
  if (diff?.behind_by !== 0 || !Array.isArray(files) || !files.length || files.length >= 300) return {};
  const valid = path => typeof path === 'string' && path.length > 0;
  if (!files.every(file => valid(file?.filename))) return {};
  const paths = files.map(file => file.filename);
  const names = [...paths];
  for (const file of files) {
    if (file.status === 'renamed') {
      if (!valid(file.previous_filename)) return { paths };
      names.push(file.previous_filename);
    } else if (!['added', 'removed', 'modified'].includes(file.status) || file.previous_filename !== undefined) {
      return { paths };
    }
  }
  return { paths, pathScope: names.every(docsOrSite) ? 'docs-site' : 'other' };
}

async function repository(api, name, releasesByName, budget) {
  const path = 'repos/' + owner + '/' + name;
  const refs = await pages(api, path + '/branches');
  async function snapshot(branch) {
    const ref = refs.find(b => b.name === branch);
    if (!ref) return null;
    const commit = await api(path + '/commits/' + ref.commit.sha);
    return { sha: commit.sha, tree: commit.commit.tree.sha };
  }
  const main = await snapshot('main');
  const dev = await snapshot('dev');
  let ahead = null;
  let behind = null;
  if (main && dev) {
    const diff = main.sha === dev.sha ? { ahead_by: 0, behind_by: 0 }
      : await api(path + '/compare/' + main.sha + '...' + dev.sha + '?per_page=1', { optional: [404] });
    ahead = diff?.ahead_by ?? null;
    behind = diff?.behind_by ?? null;
  }
  const release = await releaseInfo(api, path, releasesByName, name);
  if (main && release?.tree && main.tree !== release.tree) {
    const diff = await api(path + '/compare/' + release.sha + '...' + main.sha + '?per_page=1', { optional: [404] });
    Object.assign(release, releaseChanges(diff));
  }
  const { prs, matches } = await pullRequests(api, name, path, refs);
  const branches = await otherBranches(api, path, refs, matches, { main, dev, ahead, behind }, budget);
  // Confirm the same repository is still public immediately before including it.
  const current = await api(path);
  if (!publicRepo(current) || current.name !== name) throw new Error('Repository visibility or name changed');
  const stars = Number.isSafeInteger(current.stargazers_count) && current.stargazers_count >= 0
    ? current.stargazers_count : null;
  return { name, stars, defaultBranch: current.default_branch, main, dev, ahead, behind, release, branches, prs };
}

export async function collect({ token = process.env.GH_TOKEN, request = fetch, releasesByName } = {}) {
  const api = github(token, request);
  const inventory = (await pages(api, 'orgs/' + owner + '/repos?type=public&sort=full_name')).filter(publicRepo);
  if (!inventory.some(r => r.name === 'StartWiz')) throw new Error('Missing StartWiz in public GitHub inventory');
  const repos = [];
  // Leave room for release checks and two scheduled snapshots per hour.
  // Most branches match a merged PR and cost no additional requests.
  const budget = { remaining: 64 };
  for (const repo of inventory) repos.push(await repository(api, repo.name, releasesByName, budget));
  return { version: 1, generatedAt: new Date().toISOString(), repos };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv[2];
  if (!output) throw new Error('Usage: node scripts/report.mjs dist/report/data.json');
  const report = await collect();
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report) + '\n');
  console.log(`Collected ${report.repos.length} public repositories and ${report.repos.reduce((n, repo) => n + repo.prs.length, 0)} pull requests`);
}