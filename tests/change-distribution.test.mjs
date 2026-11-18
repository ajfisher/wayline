import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, lstat, readFile, readlink, rename, symlink, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { renderReviewHtml } from '../src/html-report.mjs';
import { renderReport } from '../src/inspect.mjs';
import { groupReviewPaths, readReviewFootprint } from '../src/review-footprint.mjs';
import { runReadCommand } from '../src/process.mjs';
import { git, preservationSnapshot, repository, write } from './helpers.mjs';

// Immutable PR identities and observed line vectors. Contents are generated;
// filenames that do not affect classification are synthetic.
const cases = [
  {
    name: 'Wayline PR #3', repository: 'ajfisher/wayline', number: 3,
    base: '7d6c312d146e77567bbf91f6e1357d77484b8b4a', head: '486ffe11247a4bc01a35b7fc99d963273962cc03',
    files: [
      ...[161, 38, 265, 742, 742, 1775, 693, 537, 179, 146, 240, 753, 753]
        .map((count, i) => [`docs/fixtures/${i === 1 ? 'README.md' : `data-${i}.json`}`, count, 0]),
      ...[11, 4, 64, 46, 97, 77, 55, 58].map((count, i) => [`docs/specs/specification-${i}.md`, count, 0]),
      ['docs/intent.md', 3, 1],
    ],
    totals: [22, 7439, 1],
    categories: { 'tests': [13, 7024, 0], 'documentation': [8, 412, 0], 'policy-intent': [1, 3, 1] },
    summaries: ['Tests and fixtures — 13 files · +7024/−0 (94% of additions)'],
  },
  {
    name: 'Wayline PR #5', repository: 'ajfisher/wayline', number: 5,
    base: 'b891ad22f524c32ee8d4fe57c03adedaddedbc99', head: '7159427e9a6628f45aa7a3932ac71d313cdddd60',
    files: [
      ...[77, 57, 22, 116, 67].map((count, i) => [`src/module-${i}.mjs`, count, 0]),
      ...[138, 55, 202].map((count, i) => [`tests/file-${i}.mjs`, count, 0]),
      ['scripts/inspect.mjs', 17, 0], ['scripts/test.mjs', 108, 0], ['.github/workflows/checks.yml', 19, 0],
      ['README.md', 14, 2], ['docs/implementation/m1a.md', 53, 0], ['docs/protocol/m1-profile.md', 3, 3],
      ['docs/protocol/v0-proposal.md', 2, 2], ['package.json', 12, 0], ['AGENTS.md', 4, 4],
    ],
    totals: [17, 966, 11],
    categories: { 'source': [5, 339, 0], 'tests': [3, 395, 0], 'scripts': [2, 125, 0], 'documentation': [4, 72, 7],
      'ci-infrastructure': [1, 19, 0], 'configuration': [1, 12, 0], 'policy-intent': [1, 4, 4] },
    summaries: ['Application and library source — 5 files · +339/−0', 'Scripts and tooling — 2 files · +125/−0',
      'Documentation — 4 files · +72/−7', 'CI and infrastructure — 1 file · +19/−0', 'Configuration — 1 file · +12/−0'],
  },
  {
    name: '3FC PR #241', repository: 'ajfisher/3fc', number: 241,
    base: '155b4d8ecc876cc8b060a217a3b3af9a14032003', head: 'fd306038cf733c37811771c110e4762761e89a6b',
    files: [
      ...[[103, 13], [7, 9], [12, 23], [6, 8]].map(([added, removed], i) => [`api/src/module-${i}.ts`, added, removed]),
      ...[[35, 0], [16, 13], [181, 0]].map(([added, removed], i) => [`api/src/tests/module-${i}.test.ts`, added, removed]),
    ],
    totals: [7, 360, 66],
    categories: { source: [4, 128, 53], tests: [3, 232, 13] },
    summaries: ['Application and library source — 4 files · +128/−53', 'Tests and fixtures — 3 files · +232/−13',
      'CI results: 9 checks observed (8 successful, 1 unknown execution). GitHub reported 1 cancelled.'],
  },
];

const volume = ({ files, additions, deletions }) => [files, additions, deletions];
const view = (footprint, { repository = 'example/synthetic', number = 1, head = footprint.head, base = footprint.base, observations = [] } = {}) => ({
  inspection: { repository: null, github: { state: 'accessible' }, inventory: [], intentPointers: [], diagnostics: [], limitations: [] },
  evidence: { subject: { repository, commit: head }, target: { kind: 'github-pull-request', number, state: 'stable',
    initial: { head, base }, current: { head, base } }, sources: [],
  reviews: { state: 'complete', refresh: 'stable', observations: [], threads: [], diagnostics: [], changes: [], footprint },
  checks: { state: 'complete', refresh: 'stable', observations, diagnostics: [] } },
});

const textLines = (label, count) => Array.from({ length: count }, (_, i) => `${label} line ${i}\n`).join('');
const commit = (root) => {
  git(root, 'add', '-A');
  git(root, 'commit', '-m', 'comparison head');
  return git(root, 'rev-parse', 'HEAD');
};
const read = (root, base, head, options) => readReviewFootprint(root, { commit: head }, { base, head }, options);

for (const scenario of cases) {
  test(`${scenario.name} change distribution from ${scenario.base.slice(0, 7)}..${scenario.head.slice(0, 7)} line vectors`, async (t) => {
    const baseline = Object.fromEntries(scenario.files.map(([path, , removed]) => [path, textLines('old', removed)]));
    const root = await repository(t, baseline);
    const base = git(root, 'rev-parse', 'HEAD');
    for (const [path, added] of scenario.files) {
      await write(root, path, textLines('new', added));
    }
    const head = commit(root);
    const capture = () => read(root, base, head, { reportedPathCount: scenario.totals[0] });
    const footprint = groupReviewPaths(await capture(), [], [], []);
    assert.deepEqual(groupReviewPaths(await capture(), [], [], []), footprint);
    assert.equal(footprint.state, 'complete');
    assert.deepEqual([footprint.base, footprint.mergeBase, footprint.head], [base, base, head]);
    assert.deepEqual(volume(footprint.totals), scenario.totals);
    assert.deepEqual(Object.fromEntries(footprint.categories.map((group) => [group.id, volume(group)])), scenario.categories);
    assert.deepEqual(footprint.areas.flatMap(({ files }) => files.map(({ path }) => path)).sort(), scenario.files.map(([path]) => path).sort());
    const observations = scenario.number === 241
      ? Array.from({ length: 9 }, (_, i) => ({
          reference: { name: `check-${i}`, checkRunId: i + 1, subject: { repository: scenario.repository, commit: head } },
          observed: { status: 'completed', conclusion: i === 8 ? 'cancelled' : 'success', workflow: null, producer: {} },
          resolution: 'resolved', binding: 'matched', freshness: 'current', execution: i === 8 ? 'unknown' : 'success',
        }))
      : [];
    const report = view(footprint, { repository: scenario.repository, number: scenario.number, observations });
    const original = JSON.stringify(report);
    for (const output of [renderReport(report), renderReviewHtml(report)]) {
      for (const expected of scenario.summaries) {
        assert(output.includes(expected), expected);
      }
      assert(output.indexOf('Change summary') < output.indexOf('Review provenance'));
      assert(output.includes('Selected file ranges: none requested.'));
      assert(output.includes('Review comments are attached to 0 files in this listing.'));
      assert(!output.includes('no path links observed'));
      assert(!output.includes('without links'));
    }
    assert.equal(JSON.stringify(report), original);
    if (scenario.number === 241) {
      assert.equal(footprint.areas.length, 1);
      assert.deepEqual([observations[8].observed.conclusion, observations[8].execution], ['cancelled', 'unknown']);
    }
  });
}

test('decision-record paths are policy and intent candidates alongside documentation and tests', async (t) => {
  const root = await repository(t);
  const base = git(root, 'rev-parse', 'HEAD');
  const categories = {
    'docs/decisions/0001-storage.md': 'policy-intent',
    'packages/api/docs/architecture/decisions/0002-cache.md': 'policy-intent',
    'decisions/0003-interface.md': 'policy-intent',
    'architecture-decision-records/0004-deploy.md': 'policy-intent',
    'docs/adr/0005-jobs.md': 'policy-intent',
    'DECISIONS.md': 'policy-intent',
    'docs/decisions-guide.md': 'documentation',
    'docs/fixtures/decisions/example.md': 'tests',
    'src/decisions/evaluate.mjs': 'source',
  };
  for (const path of Object.keys(categories)) {
    await write(root, path, 'Example content\n');
  }
  const head = commit(root);
  const footprint = groupReviewPaths(await read(root, base, head), [], [], []);
  const files = footprint.areas.flatMap((area) => area.files);
  assert.deepEqual(Object.fromEntries(files.map(({ path, category }) => [path, category])), categories);
  const report = view(footprint);
  for (const output of [renderReport(report), renderReviewHtml(report)]) {
    assert(output.includes('Policy and intent candidates — 6 files · +6/−0'));
    assert(output.includes('docs/decisions/0001-storage.md'));
  }
});

test('committed comparison retains special files and literal paths without executing diff, filter or submodule code', async (t) => {
  const unusual = ':(glob)*[x]\t\n<unsafe>\u001b.ts';
  const root = await repository(t, { 'deleted.txt': 'first\nsecond\n', 'src/plain.ts': 'before\n', 'src/mode.ts': 'unchanged\n',
    'old-name.txt': 'moved\n', 'design/layout.fig': '', 'docs/logo.png': '', 'converted': 'original\n',
    '.gitattributes': 'src/*.ts diff=trap filter=trap\n' });
  await symlink('first-target', join(root, 'link'));
  const first = git(root, 'rev-parse', 'HEAD');
  git(root, 'add', '-A');
  git(root, 'update-index', '--add', '--cacheinfo', `160000,${first},vendor/tool`);
  git(root, 'commit', '-m', 'add pointer and symlink');
  const base = git(root, 'rev-parse', 'HEAD');
  await unlink(join(root, 'deleted.txt'));
  await rename(join(root, 'old-name.txt'), join(root, 'new-name.txt'));
  await unlink(join(root, 'link'));
  await symlink('second-target', join(root, 'link'));
  await unlink(join(root, 'converted'));
  await symlink('elsewhere', join(root, 'converted'));
  await chmod(join(root, 'src/mode.ts'), 0o755);
  await write(root, 'src/plain.ts', 'changed\nwith another line\n');
  await write(root, 'design/layout.fig', Buffer.from([1, 0, 2]));
  await write(root, 'docs/logo.png', Buffer.from([3, 0, 4]));
  await write(root, unusual, 'literal\n');
  git(root, 'add', '-A');
  git(root, 'update-index', '--add', '--cacheinfo', `160000,${base},vendor/tool`);
  git(root, 'commit', '-m', 'change path types and content');
  const head = git(root, 'rev-parse', 'HEAD');
  // The worktree differs from the selected head. These commands may only use
  // the committed versions, even when local diff config points at a command.
  await write(root, 'src/plain.ts', 'dirty\nworktree\nversion\n');
  await write(root, '.gitattributes', 'src/*.ts -diff filter=trap\n');
  const before = await preservationSnapshot(root);
  const trap = 'sh -c \'touch RAN_TARGET_CODE; exit 1\'';
  git(root, 'config', 'diff.trap.command', trap);
  git(root, 'config', 'diff.trap.textconv', trap);
  git(root, 'config', 'diff.trap.cachetextconv', 'true');
  git(root, 'config', 'diff.default.binary', 'true');
  git(root, 'config', 'diff.external', trap);
  git(root, 'config', 'filter.trap.clean', trap);
  git(root, 'config', 'filter.trap.process', trap);
  git(root, 'config', 'diff.ignoreSubmodules', 'all');
  git(root, 'config', 'diff.submodule', 'log');
  git(root, 'config', 'diff.renames', 'true');
  const configPath = join(root, '.git/config');
  const configured = await readFile(configPath);
  const footprint = await read(root, base, head, { reportedPathCount: 10 });
  assert.equal(footprint.pathCount, 11);
  assert.equal(footprint.state, 'incomplete');
  assert.deepEqual(footprint.gaps, ['pr-path-count-mismatch']);
  const files = Object.fromEntries(footprint.paths.map(({ path, status, lines, category }) => [path, [status, lines.additions, lines.deletions, lines.reason, category]]));
  assert.deepEqual(files, {
    'converted': ['T', null, null, 'symlink', 'unclassified'], 'deleted.txt': ['D', 0, 2, null, 'unclassified'],
    'design/layout.fig': ['M', null, null, 'git-binary', 'design'], 'docs/logo.png': ['M', null, null, 'git-binary', 'images'],
    'link': ['M', null, null, 'symlink', 'unclassified'], 'new-name.txt': ['A', 1, 0, null, 'unclassified'],
    'old-name.txt': ['D', 0, 1, null, 'unclassified'], 'src/mode.ts': ['M', 0, 0, null, 'source'],
    'src/plain.ts': ['M', 2, 1, null, 'source'], 'vendor/tool': ['M', null, null, 'submodule', 'unclassified'],
    [unusual]: ['A', 1, 0, null, 'source'],
  });
  const grouped = groupReviewPaths(footprint, [], [], []);
  assert.deepEqual(volume(grouped.totals), [11, 4, 4]);
  assert.equal(grouped.totals.unknownLineFiles, 5);
  const report = view(grouped);
  const terminal = renderReport(report);
  const html = renderReviewHtml(report);
  assert(terminal.includes(String.raw`:(glob)*[x]\u{9}\u{a}<unsafe>\u{1b}.ts`));
  assert(html.includes(String.raw`:(glob)*[x]\u{9}\u{a}&lt;unsafe&gt;\u{1b}.ts`));
  assert(!html.includes('<unsafe>'));
  for (const output of [terminal, html]) {
    assert(output.includes('+4/−4 measured; line counts unknown for 5'));
    assert(output.includes('pr-path-count-mismatch'));
  }
  assert.equal(await readlink(join(root, 'link')), 'second-target');
  await assert.rejects(lstat(join(root, 'RAN_TARGET_CODE')), { code: 'ENOENT' });
  await write(root, '.git/info/attributes', 'src/*.ts -diff\n');
  const withLocalAttributes = await read(root, base, head, { reportedPathCount: 11 });
  assert.equal(withLocalAttributes.state, 'complete');
  assert.equal(withLocalAttributes.paths.find(({ path }) => path === 'src/plain.ts').lines.reason, 'local-attributes-present');
  await unlink(join(root, '.git/info/attributes'));
  assert.deepEqual(await readFile(configPath), configured);
  for (const key of ['diff.trap.command', 'diff.trap.textconv', 'diff.trap.cachetextconv', 'diff.default.binary', 'diff.external', 'filter.trap.clean',
    'filter.trap.process', 'diff.ignoreSubmodules', 'diff.submodule', 'diff.renames']) {
    git(root, 'config', '--unset', key);
  }
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('line bounds preserve the inventory and prevent a literal ancestor from expanding the measured set', async (t) => {
  const root = await repository(t, { 'item': 'was a regular file\n', 'ordinary.txt': 'before\n' });
  const base = git(root, 'rev-parse', 'HEAD');
  await unlink(join(root, 'item'));
  await write(root, 'item/large.txt', Buffer.alloc(2 * 1024 * 1024 + 1, 65));
  await write(root, 'ordinary.txt', 'after\n');
  const head = commit(root);
  const footprint = await read(root, base, head);
  assert.equal(footprint.state, 'complete');
  assert.equal(footprint.reportedPathCount, null);
  assert.deepEqual(footprint.paths.map(({ path, lines }) => [path, lines.additions, lines.deletions, lines.reason]), [
    ['item', null, null, 'pathspec-overlap'], ['item/large.txt', null, null, 'blob-size-limit'], ['ordinary.txt', 1, 1, null],
  ]);
});

test('the capture ceiling and unreadable path bytes expose a partial comparison', async (t) => {
  const root = await repository(t);
  const base = git(root, 'rev-parse', 'HEAD');
  for (let i = 0; i < 401; i++) {
    await write(root, `files/${String(i).padStart(3, '0')}`, 'content\n');
  }
  const head = commit(root);
  const run = async (command, args, options) => {
    const result = await runReadCommand(command, args, options);
    if (!args.includes('--raw')) {
      return result;
    }
    // APFS refuses invalid UTF-8 names. Supply an additional correctly framed
    // Git record with undecodable path bytes, without relying on the host FS.
    const firstRecord = result.stdout.subarray(0, result.stdout.indexOf(0) + 1);
    return { ...result, stdout: Buffer.concat([result.stdout, firstRecord, Buffer.from([0xff, 0])]) };
  };
  const footprint = await read(root, base, head, { reportedPathCount: 402, run });
  assert.equal(footprint.state, 'incomplete');
  assert.deepEqual(footprint.gaps, ['path-limit', 'path-encoding-unsupported']);
  assert.equal(footprint.unsupportedPathCount, 1);
  assert.equal(footprint.pathCount, 402);
  assert.equal(footprint.paths.length, 400);
  assert(footprint.paths.every(({ lines }) => lines.reason === 'path-inventory-incomplete'));
  const grouped = groupReviewPaths(footprint, [], [], []);
  const terminal = renderReport(view(grouped));
  assert(terminal.includes('402 changed files · line counts unknown for 400 · 2 files missing from this listing'));
  assert(terminal.includes('360 files omitted from terminal; listed in HTML/JSON.'));
  assert.equal(grouped.totals.additions, null);
});

test('failed and inconsistent Git comparisons never become empty or zero-change measurements', async (t) => {
  const root = await repository(t);
  const base = git(root, 'rev-parse', 'HEAD');
  git(root, 'switch', '-c', 'branch');
  await write(root, 'new.txt', 'content\n');
  const head = commit(root);
  git(root, 'switch', 'main');
  await write(root, 'base-only.txt', 'not in PR\n');
  const advancedBase = commit(root);
  const divergent = await read(root, advancedBase, head, { reportedPathCount: 1 });
  assert.deepEqual([divergent.base, divergent.mergeBase, divergent.paths[0].path, divergent.pathCount], [advancedBase, base, 'new.txt', 1]);
  const truncated = await read(root, base, head, { run: (command, args, options) => args.includes('--raw')
    ? { ok: false, limit: 'output-limit', stdout: Buffer.from('partial') }
    : runReadCommand(command, args, options) });
  assert.deepEqual([truncated.state, truncated.reason, truncated.pathCount, truncated.paths], ['incomplete', 'path-comparison-output-limit', null, []]);
  const malformed = await read(root, base, head, { run: (command, args, options) => args.includes('--numstat')
    ? { ok: true, stdout: Buffer.from('5\t0\twrong.txt\0') }
    : runReadCommand(command, args, options) });
  assert.equal(malformed.state, 'complete');
  assert.equal(malformed.pathCount, 1);
  assert.deepEqual(malformed.paths[0].lines, { additions: null, deletions: null, reason: 'line-comparison-incomplete' });
  const empty = groupReviewPaths(await read(root, base, base, { reportedPathCount: 0 }), [], [], []);
  assert.equal(empty.state, 'complete');
  assert.deepEqual(volume(empty.totals), [0, 0, 0]);
});
