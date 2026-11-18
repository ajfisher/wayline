import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { observeEvidence } from '../src/evidence.mjs';
import { createGitHubAdapter } from '../src/github.mjs';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { renderReviewHtml } from '../src/html-report.mjs';
import { groupReviewPaths } from '../src/review-footprint.mjs';
import { categoryFor } from '../src/change-purpose.mjs';
import { fixtureGit, git, preservationSnapshot, repository, write } from './helpers.mjs';

const repo = { id: 71, full_name: 'example/synthetic' };
const prId = 4934344190;
const head = 'a'.repeat(40);
const older = 'b'.repeat(40);
const base = 'c'.repeat(40);
const prAuthor = { id: 'U_author', login: 'author', __typename: 'User' };
const reviewer = { id: 'U_reviewer', login: 'reviewer', __typename: 'User' };
const created = '2026-11-10T00:01:00Z';
const updated = '2026-11-10T00:01:02Z';
const editFields = { includesCreatedEdit: false, lastEditedAt: null };
const bot = { id: 199175422, login: 'chatgpt-codex-connector[bot]', type: 'Bot' };
const comment = (id, body, fields = {}) => ({ id, body, user: bot, performed_via_github_app: { id: 1144995 },
  issue_url: `https://api.github.com/repos/${repo.full_name}/issues/12`, created_at: created, updated_at: created, ...fields });
const summary = (sha, status = 'completed', hasFindings = false, unresolved = false) => comment(31,
  `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: {
    commit_sha: sha, has_any_findings: hasFindings, has_unresolved_findings: unresolved, status,
  }, security_review: null })} -->\n\nNot used as provenance.`, { created_at: '2026-11-10T00:00:00Z', updated_at: updated });
const receipt = (sha, fields) => comment(32, `<!-- codex-review-receipt:v1 -->\n\nCodex Review: Didn't find any major issues. Nice work!\n\n**Reviewed commit:** \`${sha.slice(0, 10)}\`\n\n<!-- private footer -->`, fields);
const formal = (state, sha = head, i = 0) => ({ id: `PRR_${i}`, fullDatabaseId: String(5583769079 + i), state,
  author: i ? prAuthor : reviewer, authorAssociation: 'MEMBER', commit: { oid: sha }, submittedAt: state === 'PENDING' ? null : created,
  ...editFields, body: 'Please revisit the input boundary. <!-- private formal body not rendered -->' });
const inline = (sha, i = 0) => ({ id: `PRRC_${i}`, fullDatabaseId: String(4323919281 + i), originalCommit: { oid: sha },
  commit: { oid: head }, pullRequestReview: { fullDatabaseId: '5583769079', commit: { oid: sha } }, createdAt: created,
  updatedAt: created, ...editFields, author: reviewer, replyTo: i ? { id: 'PRRC_0' } : null,
  body: 'Consider the remaining input case. <!-- internal footer -->' });
const thread = (sha = head, fields = {}) => ({ id: 'PRRT_1', isResolved: false, isOutdated: sha !== head,
  path: 'src/change.txt', line: 2, originalLine: 1, diffSide: 'RIGHT', resolvedBy: null,
  comments: { totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [inline(sha)] }, ...fields });

const http = (body, status = 200, next = false) => ({ ok: status === 200,
  stdout: `HTTP/2.0 ${status}\r\n${next ? 'Link: <https://elsewhere.invalid>; rel="next"\r\n' : ''}\r\n${JSON.stringify(body)}` });
const listing = (key, rows) => http({ total_count: rows.length, [key]: rows });
const choose = (value, n, fallback) => typeof value === 'function' ? value(n) : value ?? fallback;

function fixture(options = {}) {
  const sha = options.sha ?? head;
  const baseSha = options.base ?? base;
  const counts = new Map();
  const calls = [];
  const github = createGitHubAdapter({ offline: options.offline, run: async (command, args) => {
    assert.equal(command, 'gh');
    assert.deepEqual(args.slice(0, 4), ['api', '--hostname', 'github.com', '--method']);
    const query = args.find((value) => value.startsWith('query='));
    const endpoint = args[6];
    const kind = query
      ? query.includes('reviewThreads(first:') ? 'reviewThreads' : 'reviews'
      : endpoint.split('?')[0].split('/').at(-1);
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    calls.push({ kind, n, args });
    if (query) {
      assert.equal(args[4], 'POST');
      assert.equal(endpoint, 'graphql');
      assert(query.startsWith('query=query('));
      assert(!query.includes('mutation'));
      const cursorIndex = args.findIndex((value) => value.startsWith('after='));
      if (cursorIndex >= 0) {
        assert.equal(args[cursorIndex - 1], '--raw-field');
      }
      const comments = choose(options.comments, n, [summary(sha), receipt(sha)]);
      const nodes = kind === 'reviews' ? choose(options.formals, n, []) : choose(options.threads, n, []);
      const connection = { totalCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null }, nodes };
      const data = { repository: { nameWithOwner: repo.full_name, databaseId: repo.id, pullRequest: {
        fullDatabaseId: String(prId), number: 12, headRefOid: sha, baseRefOid: baseSha, author: prAuthor,
        comments: { totalCount: comments.length }, [kind]: connection,
      } } };
      return options.override?.(kind, n, data) ?? http({ data });
    }
    assert.equal(args[4], 'GET');
    assert(endpoint.startsWith(`repos/${repo.full_name}`));
    const supplied = options.override?.(kind, n);
    if (supplied) {
      return supplied;
    }
    if (kind === '12') {
      return http({ id: prId, number: 12, changed_files: choose(options.pathCounts, n, undefined),
        base: { sha: choose(options.baseReads, n, baseSha), repo }, head: { sha: choose(options.headReads, n, sha), repo } });
    }
    if (kind === 'comments') {
      return http(choose(options.comments, n, [summary(sha), receipt(sha)]));
    }
    if (kind === 'check-runs') {
      return listing('check_runs', [{ id: 82, name: 'test', head_sha: sha, status: 'completed', conclusion: 'success',
        check_suite: { id: 83 }, app: { id: 15368, slug: 'github-actions' } }]);
    }
    if (kind === 'runs') {
      return listing('workflow_runs', [{ id: 84, workflow_id: 85, check_suite_id: 83, run_attempt: 1, head_sha: sha, repository: repo,
        head_repository: repo, path: '.github/workflows/checks.yml', event: 'pull_request' }]);
    }
    if (kind === 'jobs') {
      return listing('jobs', [{ id: 86, run_id: 84, run_attempt: 1, head_sha: sha, status: 'completed', conclusion: 'success',
        check_run_url: `https://api.github.com/repos/${repo.full_name}/check-runs/82` }]);
    }
    assert.equal(kind, 'synthetic');
    return http({ full_name: repo.full_name });
  } });
  return { github, calls };
}

const observe = (scenario, request = {}) => observeEvidence({ githubRepository: repo.full_name, head: older },
  { pr: 12, reviews: true, ...request }, { github: scenario.github });
const cleanRows = (report) => report.reviews.observations.filter((item) => item.mechanism === 'codex-receipt'
  && item.findingDisposition === 'reported-clean' && item.freshness === 'current');
const humanViews = (evidence) => {
  const report = { evidence, inspection: { repository: null, github: { state: 'accessible' },
    inventory: [], intentPointers: [], diagnostics: [], limitations: [] } };
  return [renderReport(report), renderReviewHtml(report)];
};

test('briefing reports empty CI and historical resolved findings separately, as on PR #3', async () => {
  const threads = Array.from({ length: 10 }, (_, i) => thread(older, { id: `PRRT_${i}`, isResolved: true,
    comments: { totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [{ ...inline(older, i), replyTo: null }] },
  }));
  const evidence = await observe(fixture({ threads, formals: [formal('COMMENTED', older)],
    override: (kind) => kind === 'check-runs' ? listing('check_runs', []) : null }));
  assert.equal(evidence.checks.state, 'complete');
  assert.deepEqual(evidence.checks.observations, []);
  assert.equal(evidence.reviews.threads.length, 10);
  for (const output of humanViews(evidence)) {
    assert(output.includes('No CI checks observed; execution coverage is unknown.'));
    assert(output.includes('Review threads observed: 0 current-head, 10 historical, 0 with unknown currency. 0 open or uncertain; 10 marked resolved by GitHub. Remediation unverified.'));
    assert(output.includes('Verified clean Codex receipts on the current head: 1. Behavioural acceptance is unassessed.'));
    assert(!output.includes('0 CI failure'));
  }
});

test('briefing reports the observed success and clean receipt as on PR #5, without treating partial CI as complete', async () => {
  const evidence = await observe(fixture());
  for (const output of humanViews(evidence)) {
    assert(output.includes('CI results: 1 check observed (1 successful).'));
    assert(output.includes('Verified clean Codex receipts on the current head: 1. Behavioural acceptance is unassessed.'));
    assert(!output.includes('execution coverage is unknown'));
  }
  const [check] = evidence.checks.observations;
  const partial = { ...evidence, checks: { ...evidence.checks, state: 'incomplete', refresh: 'not-attempted',
    observations: [{ ...check, freshness: 'unknown' }, { ...check, execution: 'failure', freshness: 'unknown',
      reference: { ...check.reference, checkRunId: 83 }, observed: { ...check.observed, conclusion: 'failure' } }],
  } };
  for (const output of humanViews(partial)) {
    assert(output.includes('CI collection incomplete; recheck not-attempted.'));
    assert(output.includes('CI results: 2 checks observed (1 successful, 1 failed). 2 with stale or unknown currency. Outcomes are partial; execution coverage is unknown.'));
  }
});

test('terminal path limit keeps early unlinked paths and retains all captured paths in HTML and JSON', async () => {
  const evidence = await observe(fixture());
  const file = (path, roles = []) => ({ path, status: 'A', roles, category: categoryFor(path),
    lines: { additions: 1, deletions: 0, reason: null } });
  const ordinary = Array.from({ length: 39 }, (_, i) => file(`docs/fixtures/ordinary-${i}.json`));
  const code = [file('src/ordinary.mjs'), file('src/source.mjs')];
  const deferred = [file('tools/AGENTS.md', ['guidance'])];
  const source = { resolution: 'resolved', binding: 'matched',
    reference: { path: code[1].path, subject: { commit: head }, startLine: 1, endLine: 3 } };
  evidence.reviews.footprint = groupReviewPaths({ state: 'complete', base, head, mergeBase: base, pathCount: 42,
    reportedPathCount: 42, gaps: [], paths: [...ordinary, ...code, ...deferred] }, [source], [], []);
  const json = JSON.stringify(evidence);
  const [terminal, html] = humanViews(evidence);
  for (const { path } of [...ordinary, code[0]]) {
    assert(terminal.includes(path), path);
  }
  for (const { path } of [code[1], ...deferred]) {
    assert(!terminal.includes(path), path);
  }
  assert.equal(terminal.match(/1 file omitted from terminal; listed in HTML\/JSON\./g)?.length, 2);
  for (const { path } of [...ordinary, ...code, ...deferred]) {
    assert(html.includes(path), path);
    assert(json.includes(path), path);
  }
  assert.equal(JSON.stringify(evidence), json);
  assert.deepEqual(humanViews(evidence), [terminal, html]);
});

test('verified Codex completion, formal states and open findings stay separate beside green CI', async () => {
  const formals = ['COMMENTED', 'APPROVED', 'CHANGES_REQUESTED', 'PENDING', 'DISMISSED'].map((state, i) => formal(state, head, i));
  const oldComment = { ...inline(older, 1), replyTo: null, pullRequestReview: { fullDatabaseId: '5583769090', commit: { oid: older } } };
  const historicalThread = thread(older, { id: 'PRRT_2', isResolved: true, resolvedBy: 'author', comments: {
    totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [oldComment],
  } });
  const report = await observe(fixture({ formals, threads: [thread(), historicalThread] }));
  assert.equal(report.checks.observations[0].execution, 'success');
  assert.equal(report.reviews.state, 'complete');
  assert.equal(report.reviews.refresh, 'stable');
  const [clean] = cleanRows(report);
  assert.equal(clean.commit, head);
  assert.equal(clean.reportedPrefix, head.slice(0, 10));
  assert.equal(clean.corroboratedBy, '31');
  assert.equal(clean.formatVersion, 1);
  assert.equal(clean.actor.appId, 1144995);
  assert.equal(clean.provenance, 'verified');
  assert.equal(clean.correspondence, 'unknown');
  assert.deepEqual(report.reviews.observations.filter((item) => item.mechanism === 'github-formal').map((item) => [item.state, item.completion, item.findingDisposition, item.freshness]), [
    ['COMMENTED', 'completed', 'commentary', 'current'], ['APPROVED', 'completed', 'unknown', 'current'],
    ['CHANGES_REQUESTED', 'completed', 'changes-requested', 'current'], ['PENDING', 'pending', 'unknown', 'unknown'],
    ['DISMISSED', 'dismissed', 'unknown', 'unknown'],
  ]);
  assert.equal(report.reviews.observations[1].actor.relation, 'pr-author');
  assert.equal(report.reviews.threads[0].state, 'open');
  const historical = report.reviews.threads[1];
  assert.equal(historical.freshness, 'stale');
  assert.equal(historical.reviewedCommit, older);
  assert.equal(historical.comments[0].originalCommit, older);
  assert.equal(historical.comments[0].anchorCommit, head);
  assert.equal(historical.remediation, 'unverified');
  assert.equal(historical.disposition, 'unknown');
  assert(!JSON.stringify(report).includes('private footer'));
  assert(!JSON.stringify(report).includes('private formal body'));
  assert.equal(report.reviews.observations[2].excerpt, 'Please revisit the input boundary.');
});

test('running, edited, spoofed, ambiguous and old Codex records cannot establish a current clean receipt', async () => {
  const clean = receipt(head);
  const duplicatePrefix = { ...clean, body: `${clean.body}\n**Reviewed commit:** \`${older.slice(0, 10)}\`` };
  const alternate = `${head.slice(0, 10)}${'e'.repeat(30)}`;
  for (const [comments, diagnostic, pin] of [
    [[summary(head, 'running', null, null), clean], null],
    [[summary(head, 'completed', true, true), clean], null],
    [[summary(head, 'completed', false, true), clean], 'CODEX_SUMMARY_FORMAT_UNSUPPORTED'],
    [[{ ...summary(head), body: summary(head).body.replace('review-state:v1', 'review-state:v2') }, clean], 'CODEX_SUMMARY_FORMAT_UNSUPPORTED'],
    [[clean], null],
    [[summary(head), { ...clean, created_at: '2026-11-10T00:00:10Z', updated_at: '2026-11-10T00:00:10Z' }], null],
    [[summary(head), receipt(head, { updated_at: updated })], 'CODEX_RECEIPT_EDITED'],
    [[summary(head), receipt(head, { performed_via_github_app: { id: 999 } })], 'CODEX_ORIGIN_UNVERIFIED'],
    [[summary(head), receipt(head, { user: { ...bot, type: 'User' } })], 'CODEX_ORIGIN_UNVERIFIED'],
    [[summary(head), receipt(head, { issue_url: 'https://api.github.com/repos/wrong/repo/issues/12' })], 'CODEX_ORIGIN_UNVERIFIED'],
    [[summary(head), duplicatePrefix], 'CODEX_RECEIPT_FORMAT_UNSUPPORTED'],
    [[summary(head), clean, { ...clean, id: 33 }], null],
    [[summary(head), clean], null, alternate],
    [[summary(head), receipt(older)], null],
    [[summary(head), comment(32, '@codex review')], null],
  ]) {
    const report = await observe(fixture({ comments }), { commit: pin });
    assert.deepEqual(cleanRows(report), []);
    if (diagnostic) {
      assert(report.reviews.observations.some((item) => item.diagnostic === diagnostic), diagnostic);
    }
  }
  const pending = await observe(fixture({ comments: [summary(head, 'running', null, null), clean] }));
  assert.equal(pending.reviews.observations[0].completion, 'pending');
  assert.equal(pending.reviews.observations[1].freshness, 'unknown');
  const stale = await observe(fixture({ comments: [summary(head), receipt(older)], formals: [formal('COMMENTED', older)] }));
  assert.equal(stale.reviews.observations[0].freshness, 'stale');
  assert.equal(stale.reviews.observations.find((item) => item.mechanism === 'codex-receipt').freshness, 'stale');
});

test('review reread invalidates current evidence on receipt edit/deletion, dismissal or thread changes', async () => {
  for (const [options, change] of [
    [{ comments: (n) => n === 1 ? [summary(head), receipt(head)] : [summary(head), receipt(head, { updated_at: updated })] }, 'changed'],
    [{ comments: (n) => n === 1 ? [summary(head), receipt(head)] : [summary(head)] }, 'disappeared'],
    [{ formals: (n) => [formal(n === 1 ? 'APPROVED' : 'DISMISSED')] }, 'dismissed'],
    [{ threads: (n) => [thread(head, { isResolved: n > 1 })] }, 'changed'],
    [{ formals: (n) => [{ ...formal('COMMENTED'), body: 'x'.repeat(300) + n }] }, 'body-changed'],
  ]) {
    const report = await observe(fixture(options));
    assert.equal(report.reviews.state, 'incomplete');
    assert.equal(report.reviews.refresh, 'changed');
    assert(report.reviews.changes.some((item) => item.change === change), change);
    assert(report.reviews.observations.every((item) => item.freshness !== 'current'));
    assert.deepEqual(cleanRows(report), []);
  }
});

test('head or base drift and edited formal reviews revoke current assertions', async () => {
  for (const options of [{ headReads: (n) => n === 1 ? head : older }, { baseReads: (n) => n === 1 ? base : older }]) {
    const report = await observe(fixture(options));
    assert.equal(report.target.state, 'changed');
    assert.deepEqual(cleanRows(report), []);
  }
  const edited = await observe(fixture({ formals: [{ ...formal('APPROVED'), lastEditedAt: updated }] }));
  assert.equal(edited.reviews.observations[0].edit, 'edited');
  assert.equal(edited.reviews.observations[0].freshness, 'unknown');
  const historic = await observe(fixture(), { commit: older });
  assert.equal(historic.reviews.observations.find((item) => item.mechanism === 'codex-receipt').subjectRelation, 'other');
  assert.equal(historic.reviews.footprint.state, 'unavailable');
});

test('bounded GraphQL pages, errors and missing comment counts do not create an empty clean set', async () => {
  const paged = fixture({ override: (kind, n, data) => {
    if (kind !== 'reviewThreads') {
      return null;
    }
    if (n > 1) {
      return http({}, 403);
    }
    data.repository.pullRequest.reviewThreads = { totalCount: 2, pageInfo: { hasNextPage: true, endCursor: '@opaque' }, nodes: [thread()] };
    return http({ data });
  } });
  const report = await observe(paged);
  assert.equal(report.reviews.state, 'incomplete');
  assert.equal(report.reviews.threads.length, 1);
  assert.equal(report.reviews.threads[0].freshness, 'unknown');
  assert.deepEqual(cleanRows(report), []);
  assert(paged.calls.find((call) => call.kind === 'reviewThreads' && call.n === 2).args.includes('after=@opaque'));
  const nested = await observe(fixture({ threads: [thread(head, { comments: {
    totalCount: 9, pageInfo: { hasNextPage: true }, nodes: [inline(head)],
  } })] }));
  assert(nested.reviews.diagnostics.some((item) => item.code === 'REVIEW_THREAD_DETAILS_INCOMPLETE'));
  assert.deepEqual(cleanRows(nested), []);
  for (const transform of [
    (data) => ({ data, errors: [{ type: 'FORBIDDEN' }] }),
    (data) => ({ data: { repository: { ...data.repository, databaseId: 99 } } }),
    (data) => ({ data: { repository: { ...data.repository, pullRequest: { ...data.repository.pullRequest, baseRefOid: older } } } }),
    (data) => ({ data: { repository: { ...data.repository, pullRequest: { ...data.repository.pullRequest, comments: { totalCount: 50 } } } } }),
  ]) {
    const uncertain = await observe(fixture({ override: (kind, _n, data) => kind === 'reviews' ? http(transform(data)) : null }));
    assert.equal(uncertain.reviews.state, 'incomplete');
    assert.deepEqual(cleanRows(uncertain), []);
  }
  const duplicate = await observe(fixture({ formals: [formal('APPROVED'), { ...formal('DISMISSED'), id: 'PRR_other' }] }));
  assert(duplicate.reviews.diagnostics.some((item) => item.reason === 'identity-invalid-or-duplicate'));
  const rootLost = await observe(fixture({ threads: [thread(head, { comments: {
    totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [inline(head, 1)],
  } })] }));
  assert.equal(rootLost.reviews.threads[0].rootCommentId, null);
  assert.equal(rootLost.reviews.threads[0].reviewedCommit, null);
  assert.equal(rootLost.reviews.state, 'incomplete');
  const contradictory = await observe(fixture({ threads: [thread()], formals: [formal('COMMENTED', older)] }));
  assert(contradictory.reviews.diagnostics.some((item) => item.code === 'REVIEW_THREAD_COMMIT_MISMATCHED'));
});

test('complete paged reviews and comments are rechecked independent of response order', async () => {
  const reviews = [formal('COMMENTED'), formal('APPROVED', head, 1)];
  const comments = [summary(head), receipt(head)];
  const scenario = fixture({ override: (kind, n, data) => {
    const index = n <= 2 ? n - 1 : 4 - n;
    const next = n % 2 === 1;
    if (kind === 'comments') {
      return http([comments[index]], 200, next);
    }
    if (kind === 'reviews') {
      data.repository.pullRequest.reviews = { totalCount: 2, pageInfo: { hasNextPage: next, endCursor: 'next-page' }, nodes: [reviews[index]] };
      return http({ data });
    }
    return null;
  } });
  const report = await observe(scenario);
  assert.equal(report.reviews.state, 'complete');
  assert.equal(report.reviews.refresh, 'stable');
  assert.equal(report.reviews.observations.length, 4);
  assert.equal(cleanRows(report).length, 1);
  assert.deepEqual(scenario.calls.filter((call) => call.kind === 'comments').map((call) => new URLSearchParams(call.args[6].split('?')[1]).get('page')), ['1', '2', '1', '2']);
});

test('combined reports group exact paths, preserve historical threads and safely render untrusted text', async (t) => {
  const workflow = '.github/workflows/checks.yml';
  const root = await repository(t, { 'src/change.txt': 'before\n', [workflow]: 'name: old\n' });
  const start = git(root, 'rev-parse', 'HEAD');
  await write(root, 'src/change.txt', 'after\nsecond\n');
  await write(root, workflow, 'name: current\n');
  await write(root, 'oversized.txt', 'x'.repeat(1024 * 1024 + 1));
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'changes for observation');
  const sha = git(root, 'rev-parse', 'HEAD');
  const before = await preservationSnapshot(root);
  const finding = thread(sha, { isOutdated: false, comments: { totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [{ ...inline(sha),
    author: { ...reviewer, login: 'unsafe<name>\u001b' }, body: 'Inspect the input. <img src=x onerror=bad()> <!-- invisible -->' }] } });
  const historical = thread(start, { id: 'PRRT_3', path: 'unmatched.txt', isResolved: true, comments: {
    totalCount: 1, pageInfo: { hasNextPage: false }, nodes: [{ ...inline(start, 1), replyTo: null }],
  } });
  const { github } = fixture({ sha, base: start, threads: [finding, historical], pathCounts: 3 });
  const report = await inspectRepository(root, { base: 'main', git: fixtureGit, github,
    evidence: { pr: 12, reviews: true, sources: [{ path: 'src/change.txt', startLine: 1, endLine: 2 }, { path: 'oversized.txt', startLine: 1, endLine: 1 }] } });
  const scope = report.evidence.reviews.footprint;
  assert.equal(scope.pathCount, 3);
  assert.equal(scope.reportedPathCount, 3);
  assert.equal(scope.mergeBase, start);
  assert.deepEqual(scope.totals, { files: 3, measuredFiles: 3, additions: 4, deletions: 2, linkedFiles: 2,
    sourceLinkedFiles: 1, checkLinkedFiles: 1, reviewLinkedFiles: 1, unknownLineFiles: 0, unlinkedFiles: 1 });
  assert.deepEqual(scope.areas.find((area) => area.area === 'src/').files[0].sourceRanges, [[1, 2]]);
  assert.deepEqual(scope.areas.find((area) => area.area === 'src/').files[0].threadIds, ['PRRT_1']);
  assert.deepEqual(scope.areas.find((area) => area.area === '.github/').files[0].checkRunIds, [82]);
  assert.deepEqual(scope.unlinkedThreadIds, ['PRRT_3']);
  const terminal = renderReport(report);
  const html = renderReviewHtml(report);
  for (const output of [terminal, html]) {
    assert(output.indexOf('Change summary') < output.indexOf('Open and uncertain threads'));
    assert(output.includes('Selected file ranges: 1 of 2 found at this commit.'));
    assert(output.includes('Selected file ranges are files and line numbers explicitly selected when generating this report.'));
    assert(output.includes('Selected file ranges cover 1 of the 3 changed files.'));
    assert(output.includes('Review comments are attached to 1 file in this listing.'));
    assert(output.includes('Changed files by purpose'));
    assert(output.includes('oversized.txt · +1/−0'));
    assert(output.includes('src/change.txt'));
    assert(output.includes('remediation unverified'));
    assert(output.includes('4323919281'));
    assert(output.includes('CI checks for this workflow: 82'));
    assert(output.includes('selected lines 1–2'));
    assert(output.includes('review comment threads PRRT_1'));
    assert(output.includes('SOURCE_BLOB_TOO_LARGE (observed 1048577 bytes; limit 1048576 bytes)'));
    assert(!output.includes('\u001b'));
    assert(!output.includes('invisible'));
    assert(!output.includes('<img'));
    for (const oldText of ['Source references:', 'Same-path evidence links', 'captured path', 'no path links observed', 'without links',
      'Volume and categories guide navigation.']) {
      assert(!output.includes(oldText), oldText);
    }
  }
  const selected = report.evidence.sources.filter((source) => source.binding === 'matched');
  for (const output of humanViews({ ...report.evidence, sources: selected })) {
    assert(output.includes('Selected file ranges: 1 of 1 found at this commit.'));
  }
  const partial = { ...report.evidence, reviews: { ...report.evidence.reviews, state: 'incomplete', refresh: 'changed',
    threads: report.evidence.reviews.threads.map((thread) => thread.id === 'PRRT_3' ? { ...thread, path: null } : thread),
  } };
  for (const output of humanViews(partial)) {
    assert(output.includes('Some review comments may be missing or have changed.'));
    assert(output.includes('1 review comment thread(s) could not be matched to a file in this listing.'));
  }
  assert(html.includes('unsafe&lt;name&gt;'));
  assert(terminal.includes('App-origin status; later editor unverified'));
  assert(html.includes(`https://github.com/${repo.full_name}/pull/12#discussion_r4323919281`));
  assert(!html.includes('<script'));
  assert.equal(report.metadata.modelCalls, 0);
  const oldPin = await inspectRepository(root, { base: 'main', git: fixtureGit, github: fixture({ sha, base: start }).github,
    evidence: { pr: 12, reviews: true, commit: start } });
  assert.equal(oldPin.evidence.reviews.footprint.reason, 'historical-base-not-established');
  const countDrift = await observeEvidence({ root, githubRepository: repo.full_name }, { pr: 12, reviews: true },
    { github: fixture({ sha, base: start, pathCounts: (n) => n === 1 ? 3 : 4 }).github });
  assert.equal(countDrift.target.state, 'stable');
  assert.equal(cleanRows(countDrift).length, 1);
  assert.equal(countDrift.reviews.footprint.state, 'incomplete');
  assert.deepEqual(countDrift.reviews.footprint.gaps, ['pr-path-count-changed']);
  assert.equal(countDrift.reviews.footprint.recheckedReportedPathCount, 4);
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('review mode is opt-in and offline HTML writes only stdout', async (t) => {
  const plain = fixture();
  assert.equal((await observe(plain, { reviews: false })).reviews, undefined);
  assert(!plain.calls.some((call) => ['comments', 'reviews', 'reviewThreads'].includes(call.kind)));
  const offline = fixture({ offline: true });
  assert.equal((await observe(offline)).reviews.state, 'not-requested');
  assert.deepEqual(offline.calls, []);
  const root = await repository(t);
  const before = await preservationSnapshot(root);
  const cli = (...flags) => execFileSync(process.execPath, ['scripts/inspect.mjs', root, '--offline', ...flags],
    { encoding: 'utf8', timeout: 5000, stdio: 'pipe' });
  assert(cli('--pr', '12', '--reviews', '--html').startsWith('<!doctype html>'));
  assert.equal(JSON.parse(cli('--pr', '12', '--reviews', '--json')).evidence.reviews.state, 'not-requested');
  assert.throws(() => cli('--pr', '12', '--reviews', '--html', '--json'), (error) => error.status === 2);
  assert.deepEqual(await preservationSnapshot(root), before);
});
