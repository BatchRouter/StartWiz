'use strict';

const $ = selector => document.querySelector(selector);
const github = 'https://github.com/BatchRouter/';
const local = location.protocol === 'file:';
const endpoint = local ? 'https://batchrouter.github.io/StartWiz/report/data.json' : './data.json';
const marks = JSON.parse($('#marks')?.textContent || '{}');
const pageSize = 50;
const number = new Intl.NumberFormat('en');
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
let snapshot;
let rows;
let filtered = [];
let lastCheck = 0;
let message = '';
let view = 'branches';
let order;
let ascending;
let page = 1;

function element(tag, value, className) {
  const item = document.createElement(tag);
  if (value != null) item.textContent = value;
  if (className) item.className = className;
  return item;
}

function link(text, url, className) {
  const item = element('a', text, className);
  item.href = url;
  item.target = '_blank';
  item.rel = 'noopener noreferrer';
  return item;
}

function badge(text, tone = '') {
  return element('span', text, 'pill ' + tone);
}

function repository(name) {
  const item = link(name, github + encodeURIComponent(name), 'repo');
  const id = name.toLowerCase();
  const file = id === 'startwiz' || id === 'batchrouter.github.io' ? 'startwiz.svg' : id + '-mark.svg';
  const initial = () => element('span', name[0], 'initial');
  if (!Object.hasOwn(marks, file)) {
    item.prepend(initial());
    return item;
  }
  const img = element('img');
  img.alt = '';
  img.width = img.height = 24;
  img.onerror = () => img.replaceWith(initial());
  img.src = marks[file];
  item.prepend(img);
  return item;
}

function age(date) {
  const minutes = Math.floor((Date.now() - Date.parse(date)) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  if (minutes < 10080) return Math.floor(minutes / 1440) + 'd ago';
  return date.slice(0, 10);
}

function time(date) {
  if (!date) return '—';
  const el = element('time', age(date));
  el.dateTime = date;
  el.title = new Date(date).toLocaleString();
  return el;
}

function historyLabel(repo) {
  if (!repo.dev) return 'No dev branch';
  if (!repo.main) return 'No main branch';
  if (repo.dev.sha === repo.main.sha) return 'Identical';
  if (repo.ahead == null || repo.behind == null) return 'Unknown history';
  if (repo.ahead && repo.behind) return 'Diverged';
  if (repo.ahead) return 'Dev ahead';
  if (repo.behind) return 'Dev behind';
  return 'Different commits';
}

function compare(a, b) {
  if (!a?.tree || !b?.tree) return 'Unknown';
  return a.tree === b.tree ? 'Same' : 'Different';
}

function requestState(pr) {
  if (pr.state === 'merged') return 'Merged';
  if (pr.state === 'closed') return 'Closed';
  if (pr.draft) return 'Draft';
  return 'Open';
}

function checks(pr) {
  if (pr.state !== 'open') return '';
  const notes = [];
  if (['DIRTY', 'CONFLICTING'].includes(pr.mergeState)) notes.push('Conflicts');
  else if (pr.mergeState === 'BEHIND') notes.push('Behind base');
  else if (pr.mergeState) notes.push(pr.mergeState[0] + pr.mergeState.slice(1).toLowerCase().replaceAll('_', ' '));
  notes.push(pr.checks ? 'Checks ' + pr.checks.toLowerCase().replaceAll('_', ' ') : 'No checks reported');
  if (pr.review) notes.push(pr.review.toLowerCase().replaceAll('_', ' '));
  return notes.join(' · ');
}

const branchStates = {
  open: { label: 'Open PR', tone: 'sky' },
  unmerged: { label: 'Unmerged', tone: 'gold' },
  merged: { label: 'Merged', tone: 'good' },
  closed: { label: 'Closed PR', tone: 'mauve' },
  unknown: { label: 'Unknown', tone: '' },
};

function branchStatus(r) {
  const item = element('div');
  const pill = badge(r.statusLabel, branchStates[r.status].tone);
  if (r.status === 'unmerged') pill.title = 'This commit is outside main and dev. The changes may have been copied under another commit.';
  if (r.status === 'unknown') pill.title = 'This snapshot could not verify the merge status.';
  item.append(pill);
  if (r.prNumber) item.append(link('#' + r.prNumber, r.project + '/pull/' + r.prNumber, 'request'));
  return item;
}

function comparisonUrl(row, name) {
  const base = row.bases.find(b => b.name === name);
  return base ? row.project + '/compare/' + encodeURIComponent(base.sha) + '...' + encodeURIComponent(row.sha) : '';
}

// Compare the exact commits in this snapshot, even after a branch moves.
function branchComparisons(row) {
  const links = element('span');
  for (const base of row.bases) {
    if (links.childElementCount) links.append(' · ');
    const compare = link(base.name, comparisonUrl(row, base.name));
    compare.title = 'Compare ' + row.branch + ' with ' + base.name + ' on GitHub';
    links.append(compare);
  }
  return row.bases.length ? links : '—';
}

// Old snapshots have paths but lack rename evidence. Never infer a scope from those.
function releaseScope(release) {
  const paths = release.paths;
  if (Array.isArray(paths) && paths.length && paths.length < 300) {
    if (release.pathScope === 'docs-site') return 'Docs/site only';
    if (release.pathScope === 'other') return 'Other paths';
  }
  return 'Scope unknown';
}

function collect(repos) {
  const branches = [], all = [], other = [];
  for (const repo of repos) {
    const { name, dev, main, release } = repo;
    const project = github + encodeURIComponent(name);
    const shared = name.toLowerCase() === 'batchrouter.github.io';
    const files = compare(dev, main);
    const released = release ? compare(release, main) : 'No release';
    const requests = repo.prs.map(pr => ({
      ...pr, name, project, stateLabel: requestState(pr), status: checks(pr),
      url: project + '/pull/' + pr.number, route: pr.head + ' → ' + pr.base,
    })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const open = requests.filter(pr => pr.state === 'open');
    all.push(...requests);
    branches.push({
      ...repo, project, shared, files, released, history: historyLabel(repo),
      scope: released === 'Different' ? releaseScope(release) : '',
      open: open.length, total: requests.length, merged: requests.filter(pr => pr.state === 'merged').length,
      promotions: open.filter(pr => pr.head === 'dev' && pr.base === 'main').map(pr => '#' + pr.number).join(' '),
      updated: requests[0]?.updatedAt, tag: release?.tag,
    });
    const bases = ['main', 'dev'].filter(key => repo[key]?.sha).map(key => ({ name: key, sha: repo[key].sha }));
    for (const branch of repo.branches) {
      if (['main', 'dev'].includes(branch.name)) continue;
      const tip = !main ? 'No main branch' : branch.sha === main.sha ? 'Same tip as main' :
        branch.sha === dev?.sha ? 'Same tip as dev' : 'Other tip';
      const status = Object.hasOwn(branchStates, branch.status) ? branch.status : 'unknown';
      other.push({ name, project, branch: branch.name, sha: branch.sha, tip, bases,
        status, statusLabel: branchStates[status].label, prNumber: branch.prNumber,
        url: project + '/tree/' + encodeURIComponent(branch.name) });
    }
  }
  return { branches, open: all.filter(pr => pr.state === 'open'), all, other };
}

function showMetrics() {
  const wiz = rows.branches.filter(repo => !repo.shared);
  const same = wiz.filter(repo => repo.files === 'Same').length;
  const versions = wiz.filter(repo => repo.released === 'Same').length;
  const previews = wiz.filter(repo => repo.release?.preview).length;
  const merged = rows.all.filter(pr => pr.state === 'merged').length;
  const closed = rows.all.length - merged - rows.open.length;
  function metric(label, count, detail, tab, state, tone) {
    const button = element('button', null, tone);
    button.append(element('span', label), element('strong', number.format(count)), element('small', detail));
    button.onclick = () => selectView(tab, { state });
    return button;
  }
  $('#metrics').replaceChildren(
    metric('Dev matches main', same, 'of ' + wiz.length + ' Wiz repos by files', 'branches', 'Same', 'good'),
    metric('Release files match', versions, 'of ' + wiz.length + ' on main · ' + previews + ' previews', 'branches', 'Release matches', 'sky'),
    metric('Open PRs', rows.open.length, rows.open.filter(pr => pr.draft).length + ' drafts', 'open', '', 'gold'),
    metric('All pull requests', rows.all.length, number.format(merged) + ' merged · ' + closed + ' closed', 'all', '', 'mauve')
  );
  $('#scope').textContent = wiz.length + ' public Wiz repositories' +
    (wiz.length < rows.branches.length ? ' · PR counts include the shared website.' : '');
}

function branchCell(r) {
  if (!r.dev || !r.main) return '—';
  const item = link(r.files === 'Same' ? 'Match' : r.files, r.project + '/compare/main..dev', 'pill');
  if (r.files === 'Same') item.classList.add('good');
  if (r.files === 'Different') item.classList.add('gold');
  item.title = 'Compare dev and main on GitHub';
  return item;
}

function detailsButton(repo) {
  const button = element('button', 'Details', 'inspect');
  button.setAttribute('aria-label', 'Details for ' + repo.name);
  button.onclick = () => showDetails(repo);
  return button;
}

function showDetails(r) {
  const dialog = $('#details');
  const content = $('#breakdown');
  $('#project').textContent = r.name;
  content.replaceChildren();
  function section(title) {
    content.append(element('h3', title));
    const list = element('dl');
    content.append(list);
    return list;
  }
  function entry(list, label, value) {
    const dd = element('dd');
    dd.append(value);
    list.append(element('dt', label), dd);
  }
  const refs = section('Branch tips');
  for (const id of ['dev', 'main']) {
    const branch = r[id];
    const label = id + (id === r.defaultBranch ? ' · default' : '');
    entry(refs, label, branch ? link(branch.sha.slice(0, 12), r.project + '/commit/' + branch.sha, 'tag') : 'No branch');
  }
  if (r.dev && r.main) {
    const label = r.files === 'Same' ? 'Matching files' : 'Compare files';
    entry(refs, 'Dev vs main', link(label, r.project + '/compare/' + r.main.sha + '..' + r.dev.sha));
  }

  const requests = section('Pull requests');
  entry(requests, 'Open', String(r.open));
  entry(requests, 'Merged', String(r.merged));
  entry(requests, 'Closed without merging', String(r.total - r.open - r.merged));
  if (r.promotions) entry(requests, 'Open from dev to main', r.promotions);

  const release = r.release;
  if (release) {
    const label = release.preview ? 'Latest prerelease' : 'Latest release';
    const version = section(label);
    const url = r.project + '/releases/tag/' + encodeURIComponent(r.tag);
    entry(version, 'Tag', link(r.tag, url, 'tag'));
    entry(version, 'Published', new Date(release.publishedAt).toLocaleDateString());
    entry(version, 'Assets', String(release.assets));
    if (r.main && release.sha) {
      const diff = r.project + '/compare/' + release.sha + '..' + r.main.sha;
      entry(version, 'Release vs main', link(r.released === 'Same' ? 'Matching files' : 'Compare files', diff));
    }
    if (r.scope) {
      entry(version, 'Changed paths', r.scope);
      const explanation = r.scope === 'Docs/site only'
        ? 'Only recognized documentation and static website paths changed.'
        : r.scope === 'Other paths'
          ? 'At least one path falls outside the documentation and static website list. Renames include both names in this check.'
          : 'This snapshot could not classify the full list of changes.';
      content.append(element('p', explanation + ' Check the comparison before deciding whether a new build is needed.'));
    }
    if (release.paths?.length) {
      content.append(element('h3', 'Files changed since ' + r.tag + ' (' + release.paths.length + ')'));
      const paths = element('ul');
      for (const path of release.paths) paths.append(element('li', path));
      content.append(paths);
    }
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}

function releaseCell(r) {
  const item = element('div');
  if (!r.release) return r.shared ? 'Website' : 'No release';
  const tag = link(r.tag, r.project + '/releases/tag/' + encodeURIComponent(r.tag), 'tag');
  tag.title = r.release.assets + ' release files · ' + r.release.publishedAt;
  item.append(tag);
  if (r.release.preview) item.append(badge('Preview', 'gold'));
  const count = r.release.paths?.length;
  const changes = count ? count + (count === 1 ? ' file differs' : ' files differ') : 'Files differ';
  const detail = r.released === 'Same' ? 'Files match main' : r.released === 'Different' ? changes : 'Unknown';
  const comparison = r.release.sha && r.main
    ? link(detail, r.project + '/compare/' + encodeURIComponent(r.release.sha) + '..' + encodeURIComponent(r.main.sha))
    : element('span', detail);
  comparison.className = r.released === 'Different' ? 'sub different' : 'sub';
  comparison.title = 'Compare the latest release with main';
  item.append(comparison);
  if (r.scope) item.append(element('span', r.scope, 'sub'));
  return item;
}

function showHistory(r) {
  const group = element('div', r.history);
  if (r.main && r.dev && r.history !== 'Identical') {
    group.append(element('span', (r.ahead ?? '–') + ' ahead · ' + (r.behind ?? '–') + ' behind', 'sub'));
  }
  return group;
}

function prCount(repo, tab) {
  const count = tab === 'open' ? repo.open : repo.total;
  if (!count) return element('span', '0', 'zero');
  const button = element('button', number.format(count), 'drill');
  button.setAttribute('aria-label', (tab === 'open' ? 'Open' : 'All') + ' PRs for ' + repo.name);
  button.onclick = () => selectView(tab, { repo: repo.name });
  return button;
}

function prLabel(pr) {
  const item = element('div');
  item.append(link(pr.title || '#' + pr.number, pr.url, 'title'));
  item.append(element('span', '#' + pr.number + ' · ' + (pr.author || 'Deleted account'), 'sub'));
  return item;
}

const scope = { key: 'name', label: 'Repository', render: r => repository(r.name) };
const requestColumns = [
  scope,
  { key: 'title', label: 'Pull request', render: prLabel },
  { key: 'stateLabel', label: 'State', render: r => badge(r.stateLabel, { Open: 'good', Merged: 'mauve', Closed: 'red' }[r.stateLabel]) },
  { key: 'route', label: 'Head → base', render: r => element('code', r.route) },
  { key: 'updatedAt', label: 'Updated', render: r => time(r.updatedAt) },
];
const views = {
  branches: {
    placeholder: 'Search repo, release or commit…',
    note: 'Release comparisons include docs and websites. A difference alone doesn’t mean an app needs a new build. Ahead and behind count commits on dev relative to main.',
    filters: {
      'Different': r => r.files === 'Different',
      'Same': r => r.files === 'Same',
      'Identical': r => r.history === 'Identical',
      'Dev ahead': r => r.history === 'Dev ahead',
      'Dev behind': r => r.history === 'Dev behind',
      'Diverged': r => r.history === 'Diverged',
      'Missing branch': r => !r.dev || !r.main,
      'Release matches': r => r.released === 'Same',
      'Release differs': r => r.released === 'Different',
      'Docs/site only': r => r.scope === 'Docs/site only',
      'Other paths': r => r.scope === 'Other paths',
      'Scope unknown': r => r.scope === 'Scope unknown',
      'Preview': r => r.release?.preview,
      'No release': r => !r.release && !r.shared,
    },
    columns: [
      { ...scope, render: repo => {
        const cell = document.createDocumentFragment();
        cell.append(repository(repo.name), detailsButton(repo));
        return cell;
      } },
      { key: 'files', label: 'Files', render: branchCell },
      { key: 'history', label: 'Dev history', render: showHistory },
      { key: 'open', label: 'Open', render: r => prCount(r, 'open') },
      { key: 'total', label: 'All PRs', render: r => prCount(r, 'all') },
      { key: 'tag', label: 'Latest release', render: releaseCell },
      { key: 'updated', label: 'Last PR update', render: r => time(r.updated) },
    ],
  },
  open: {
    placeholder: 'Search title, repo, author, branch…',
    note: 'Checks and reviews reflect the latest GitHub snapshot.',
    filters: {
      'Draft': r => r.draft,
      'Conflicts': r => ['DIRTY', 'CONFLICTING'].includes(r.mergeState),
      'Checks failed': r => ['FAILURE', 'ERROR'].includes(r.checks),
      'Checks pending': r => ['PENDING', 'EXPECTED'].includes(r.checks),
      'Checks passed': r => r.checks === 'SUCCESS',
      'Review required': r => r.review === 'REVIEW_REQUIRED',
      'Dev to main': r => r.head === 'dev' && r.base === 'main',
    },
    columns: [...requestColumns.slice(0, -1), { key: 'status', label: 'Checks & review' }, requestColumns.at(-1)],
  },
  all: {
    placeholder: 'Search PR title, #number, author, branch…',
    note: 'Closed means the pull request was closed without merging.',
    filters: { Open: r => r.state === 'open', Merged: r => r.state === 'merged', Closed: r => r.state === 'closed' },
    columns: requestColumns,
  },
  other: {
    placeholder: 'Search repo, branch, PR or commit…',
    note: 'Active includes open PRs and unmerged branches without a PR.',
    filters: {
      active: r => r.status === 'open' || r.status === 'unmerged',
      ...Object.fromEntries(Object.keys(branchStates).map(key => [key, r => r.status === key])),
    },
    columns: [
      scope,
      { key: 'branch', label: 'Branch', render: r => link(r.branch, r.url) },
      { key: 'statusLabel', label: 'Status', render: branchStatus },
      { key: 'tip', label: 'Compare with', render: branchComparisons, sortable: false },
      { key: 'sha', label: 'Commit', render: r => link(r.sha.slice(0, 9), r.project + '/commit/' + encodeURIComponent(r.sha), 'tag') },
    ],
  },
};

function matches(row, search, repo) {
  if (repo && row.name !== repo) return false;
  if (!search) return true;
  return Object.values(exportRow(row)).join(' ').toLowerCase().includes(search);
}

function draw() {
  const { columns, filters, note } = views[view];
  const search = $('#search').value.trim().toLowerCase();
  const repo = $('#repo').value;
  const state = $('#state').value;
  const filter = Object.hasOwn(filters, state) ? filters[state] : null;
  const other = view === 'other';
  $('#clear').hidden = !(repo || search || (other ? state !== 'active' : state));
  $('#note').textContent = note;
  const matching = rows[view].filter(r => matches(r, search, repo));
  filtered = filter ? matching.filter(filter) : matching;
  if (other) {
    const counts = { all: matching.length, active: 0 };
    for (const row of matching) {
      counts[row.status] = (counts[row.status] ?? 0) + 1;
      if (filters.active(row)) counts.active++;
    }
    for (const option of $('#state').options) {
      const key = option.value;
      const label = key === 'all' ? 'All branches' : key === 'active' ? 'Active' : branchStates[key].label;
      option.textContent = label + ' (' + number.format(counts[key] ?? 0) + ')';
    }
    if (counts.unknown) $('#note').textContent += ' Unknown status for ' + number.format(counts.unknown) + '.';
  }
  filtered.sort((a, b) => {
    if (view === 'branches' && order === 'name' && a.shared !== b.shared) return a.shared ? 1 : -1;
    if (a[order] == null || b[order] == null) return Number(a[order] == null) - Number(b[order] == null);
    return (ascending ? 1 : -1) * collator.compare(a[order], b[order]);
  });

  const last = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.min(page, last);
  const total = other ? matching.length : rows[view].length;
  $('#count').textContent = number.format(filtered.length) + ' of ' + number.format(total) + (other ? ' branches' : ' rows');
  $('#csv').disabled = !filtered.length;
  $('.pagination').hidden = last < 2;
  $('#page').textContent = 'Page ' + page + ' of ' + last;
  $('#previous').disabled = page === 1;
  $('#next').disabled = page === last;
  $('#empty').hidden = Boolean(filtered.length);
  $('table').hidden = !filtered.length;
  const quiet = view === 'open' && !rows.open.length;
  const inactive = other && state === 'active' && !filtered.length && matching.length > 0;
  $('#empty h2').textContent = quiet ? 'No open pull requests' : inactive ? 'No active branches' : 'No matches';
  $('#empty p').textContent = quiet ? 'All requests were merged or closed at the last update.' :
    inactive ? 'Show all to include merged branches, closed PRs and unverified results.' : 'Clear the filters or try another search.';
  $('#show-all').hidden = !inactive;

  const header = element('tr');
  for (const {key, label, sortable = true} of columns) {
    const th = element('th');
    th.scope = 'col';
    if (!sortable) {
      th.textContent = label;
      header.append(th);
      continue;
    }
    if (order === key) th.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
    const button = element('button', label);
    button.onclick = () => {
      ascending = order === key ? !ascending : !['open', 'total', 'updated', 'updatedAt'].includes(key);
      order = key;
      page = 1;
      draw();
      $('th[aria-sort] button').focus({ preventScroll: true });
    };
    th.append(button);
    header.append(th);
  }
  $('thead').replaceChildren(header);
  const fragment = document.createDocumentFragment();
  for (const row of filtered.slice((page - 1) * pageSize, page * pageSize)) {
    const tr = element('tr');
    for (const { key, label, render } of columns) {
      const td = element('td', null, key);
      td.dataset.label = label;
      if (key === 'status' && (['FAILURE', 'ERROR'].includes(row.checks) ||
          ['DIRTY', 'CONFLICTING'].includes(row.mergeState))) td.classList.add('alert');
      td.append(render ? render(row) : row[key] ?? '—');
      tr.append(td);
    }
    fragment.append(tr);
  }
  $('tbody').replaceChildren(fragment);
  const params = new URLSearchParams({ view });
  if (repo) params.set('repo', repo);
  if (state) params.set('state', state);
  if (search) params.set('q', $('#search').value);
  if (order) params.set('sort', order);
  if (!ascending) params.set('desc', '1');
  if (page > 1) params.set('page', page);
  if (!local) history.replaceState(null, '', '?' + params);
}

function selectView(tab, options = {}) {
  view = tab;
  const config = views[view];
  $('.results').dataset.view = view;
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tab === view));
    if (button.dataset.tab === view) $('table').setAttribute('aria-label', button.textContent);
  }
  const other = view === 'other';
  $('#state').replaceChildren(other ? new Option('All branches', 'all') : new Option('All statuses', ''));
  $('#state').hidden = !Object.keys(config.filters).length;
  for (const key of Object.keys(config.filters)) {
    $('#state').add(new Option(key === 'Same' || key === 'Different' ? key + ' files' : key, key));
  }
  const valid = Object.hasOwn(config.filters, options.state) || (other && options.state === 'all');
  $('#state').value = valid ? options.state : other ? 'active' : '';
  $('#search').value = options.q || '';
  $('#search').placeholder = config.placeholder;
  $('#repo').value = options.repo || '';
  const column = config.columns.find(c => c.key === options.sort && c.sortable !== false);
  order = column?.key || (view === 'open' || view === 'all' ? 'updatedAt' : 'name');
  ascending = column ? options.desc !== '1' : order === 'name';
  page = Number.isSafeInteger(+options.page) && +options.page > 0 ? +options.page : 1;
  draw();
}

function exportRow(r) {
  const base = { Repository: r.name };
  if (view === 'branches') return {
    ...base, Files: r.files, History: r.history, 'Dev ahead': r.ahead, 'Dev behind': r.behind,
    'Dev SHA': r.dev?.sha, 'Main SHA': r.main?.sha, Default: r.defaultBranch,
    Open: r.open, 'Open dev to main': r.promotions, Merged: r.merged, 'Closed unmerged': r.total - r.open - r.merged,
    'All PRs': r.total, 'PR updated UTC': r.updated, Release: r.tag, 'Release vs main': r.released, 'Release change scope': r.scope,
    Preview: r.release?.preview, 'Published UTC': r.release?.publishedAt, Assets: r.release?.assets,
    'Tag commit': r.release?.sha, 'Changed paths': r.release?.paths?.join(' | '), URL: r.project,
  };
  if (view === 'other') return {
    ...base, Branch: r.branch, Status: r.statusLabel, PR: r.prNumber ? '#' + r.prNumber : '',
    SHA: r.sha, Comparison: r.tip, URL: r.url,
    'Compare with main': comparisonUrl(r, 'main'), 'Compare with dev': comparisonUrl(r, 'dev'),
  };
  return {
    ...base, PR: '#' + r.number, Title: r.title, State: r.stateLabel, Author: r.author,
    Head: r.head, Base: r.base, Draft: r.draft, Checks: r.checks, Review: r.review,
    'Merge state': r.mergeState, 'Created UTC': r.createdAt, 'Updated UTC': r.updatedAt,
    'Merged UTC': r.mergedAt, 'Closed UTC': r.closedAt, URL: r.url,
  };
}

function csvCell(value) {
  const field = String(value ?? '');
  const prefix = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(field) ? "'" : '';
  return '"' + prefix + field.replaceAll('"', '""') + '"';
}

function download() {
  const data = filtered.map(exportRow);
  const records = [Object.keys(data[0]), ...data.map(Object.values)];
  const lines = records.map(fields => fields.map(csvCell).join(','));
  const blob = new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = element('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'wiz-' + view + '-' + snapshot.generatedAt.slice(0, 10) + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function apply(data) {
  if (data?.version !== 1 || !Number.isFinite(Date.parse(data.generatedAt)) ||
      !Array.isArray(data.repos) || !data.repos.length) throw Error('Invalid snapshot');
  if (snapshot && Date.parse(snapshot.generatedAt) >= Date.parse(data.generatedAt)) return;
  const next = collect(data.repos);
  const repo = $('#repo').value;
  $('#repo').replaceChildren(new Option('All repositories', ''));
  const names = next.branches.map(r => r.name).sort(collator.compare);
  for (const name of names) $('#repo').add(new Option(name, name));
  $('#repo').value = repo;
  rows = next;
  showMetrics();
  if (snapshot) draw();
  else {
    const params = Object.fromEntries(new URLSearchParams(location.search));
    const first = 'branches';
    selectView(Object.hasOwn(views, params.view) ? params.view : first, params);
    $('#report').hidden = false;
  }
  snapshot = data;
}

function freshness() {
  if (!snapshot) return;
  const stamp = snapshot.generatedAt;
  const stale = Date.now() - Date.parse(stamp) > 90 * 60_000;
  $('#updated').textContent = 'Updated ' + age(stamp).toLowerCase() + ' · ' + stamp.slice(11, 16) + ' UTC';
  $('#updated').title = new Date(stamp).toLocaleString();
  $('#updated').classList.toggle('late', stale || Boolean(message));
  $('#issue').textContent = message || (stale ? 'This snapshot is over 90 minutes old. GitHub updates may be delayed.' : '');
  $('#issue').hidden = !$('#issue').textContent;
}

async function refresh() {
  if ($('#refresh').getAttribute('aria-busy') === 'true') return;
  $('#refresh').disabled = true;
  $('#refresh').setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(endpoint, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(25_000) });
    if (!response.ok) throw Error('Unable to fetch report');
    apply(await response.json());
    if (local) {
      try { localStorage.setItem('wiz-report-cache', JSON.stringify(snapshot)); } catch { /* Storage is optional. */ }
    }
    message = '';
  } catch {
    if (!snapshot) {
      $('#updated').textContent = 'Snapshot unavailable';
      $('#issue').textContent = 'Could not load the report. Try Refresh or visit BatchRouter on GitHub.';
      $('#issue').hidden = false;
    } else {
      message = 'Could not refresh from GitHub Pages. Showing the last available snapshot.';
    }
  } finally {
    lastCheck = Date.now();
    freshness();
    $('#refresh').disabled = false;
    $('#refresh').setAttribute('aria-busy', 'false');
  }
}

function autoCheck() {
  if (document.hidden) return;
  freshness();
  if (Date.now() - lastCheck >= 5 * 60_000) refresh();
}

function theme(mode) {
  document.documentElement.dataset.theme = mode;
  $('#theme').textContent = mode === 'dark' ? 'Light mode' : 'Dark mode';
  try { localStorage.setItem('wiz-report-theme', mode); } catch { /* Private browsing. */ }
}
let initialTheme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
try { initialTheme = localStorage.getItem('wiz-report-theme') || initialTheme; } catch { /* Use the default. */ }
theme(initialTheme);
$('#theme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#data').href = endpoint;
$('#csv').onclick = download;
$('#refresh').onclick = refresh;
$('#clear').onclick = () => selectView(view);
$('#show-all').onclick = () => {
  $('#state').value = 'all';
  draw();
  $('#state').focus();
};
for (const el of document.querySelectorAll('[data-tab]')) {
  el.onclick = () => selectView(el.dataset.tab, { repo: $('#repo').value });
}
for (const el of document.querySelectorAll('.filters select, .filters input')) {
  el.oninput = () => { page = 1; draw(); };
}
function goTo(offset) {
  page += offset;
  draw();
  $('.filters').scrollIntoView();
}
$('#previous').onclick = () => goTo(-1);
$('#next').onclick = () => goTo(1);
window.addEventListener('online', refresh);
document.addEventListener('visibilitychange', autoCheck);
if (local) {
  // Render immediately, even when a network request stalls.
  try { apply(JSON.parse($('#snapshot').textContent)); } catch { /* A plain source checkout has no embedded data. */ }
  try { apply(JSON.parse(localStorage.getItem('wiz-report-cache'))); } catch { /* No cached copy. */ }
  freshness();
}
setInterval(autoCheck, 60_000);
refresh();
