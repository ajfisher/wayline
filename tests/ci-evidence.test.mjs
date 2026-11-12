import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createGitHubAdapter } from '../src/github.mjs';
import { observeEvidence, renderEvidence } from '../src/evidence.mjs';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { fixtureGit, git, preservationSnapshot, repository, write } from './helpers.mjs';

const head = 'a'.repeat(40);
const other = 'b'.repeat(40);
const base = 'c'.repeat(40);
const repo = { id: 71, full_name: 'example/synthetic' };
const pull = (sha) => ({ id: 72, number: 12, base: { sha: base, repo }, head: { sha, repo } });
const check = (sha, id = 101, outcome = 'success') => ({ id, head_sha: sha, name: 'test',
  status: outcome === null ? 'in_progress' : 'completed', conclusion: outcome, check_suite: { id: 20 },
  app: { id: 15368, slug: 'github-actions' }, output: { text: 'private payload not for the report' },
});
const workflow = (sha, latestAttempt = 1) => ({ id: 41, workflow_id: 42, check_suite_id: 20, run_attempt: latestAttempt,
  head_sha: sha, repository: repo, head_repository: repo, path: '.github/workflows/checks.yml', event: 'pull_request', pull_requests: [] });
const job = (run, row, attempt = 1) => ({ id: 600 + row.id, run_id: run.id, head_sha: row.head_sha, run_attempt: attempt,
  check_run_url: `https://api.github.com/repos/${repo.full_name}/check-runs/${row.id}`, status: row.status, conclusion: row.conclusion });

function http(body, status = 200, next = false) {
  // A Link can advertise a page but cannot select the next host or endpoint.
  const header = next ? 'Link: <https://not-the-provider.invalid/another-page>; rel="next"\r\n' : '';
  return { ok: status === 200, stdout: `HTTP/2.0 ${status}\r\n${header}\r\n${JSON.stringify(body)}` };
}
const list = (key, rows, total = rows.length, next = false) => http({ total_count: total, [key]: rows }, 200, next);

function fixtureAdapter(respond, { offline = false } = {}) {
  const calls = [];
  const github = createGitHubAdapter({ offline, run: async (command, args, { env }) => {
    assert.equal(command, 'gh');
    assert.deepEqual(args.slice(0, -1), ['api', '--hostname', 'github.com', '--method', 'GET', '--include']);
    assert.equal(env.GH_PROMPT_DISABLED, '1');
    assert.equal(env.GH_TELEMETRY, 'false');
    assert.equal(env.GH_NO_UPDATE_NOTIFIER, '1');
    const url = new URL(args.at(-1), 'https://api.github.com/');
    assert.equal(url.origin, 'https://api.github.com');
    assert(url.pathname.startsWith(`/repos/${repo.full_name}`));
    const n = calls.filter((call) => call.pathname === url.pathname).length + 1;
    calls.push(url);
    return respond(url, n);
  } });
  return { github, calls };
}

function scenario({ sha = head, pr = () => http(pull(sha)), checks = [check(sha)], runs = [workflow(sha)],
  jobs = [job(workflow(sha), check(sha))], override } = {}) {
  return fixtureAdapter((url, n) => {
    const supplied = override?.(url, n);
    if (supplied) {
      return supplied;
    }
    if (url.pathname.endsWith('/pulls/12')) {
      return pr(n);
    }
    if (url.pathname === `/repos/${repo.full_name}`) {
      return http({ full_name: repo.full_name });
    }
    if (url.pathname.endsWith('/check-runs')) {
      assert(url.pathname.includes(`/commits/${sha}/`));
      assert.equal(url.searchParams.get('filter'), 'all');
      return list('check_runs', n === 1 ? checks : [...checks].reverse());
    }
    if (url.pathname.endsWith('/actions/runs')) {
      assert.equal(url.searchParams.get('head_sha'), sha);
      return list('workflow_runs', n === 1 ? runs : [...runs].reverse());
    }
    const match = /\/actions\/runs\/(\d+)\/jobs$/.exec(url.pathname);
    assert(match, `unexpected route ${url.pathname}`);
    assert.equal(url.searchParams.get('filter'), 'all');
    return list('jobs', jobs.filter((item) => item.servedFor === Number(match[1]) || (!item.servedFor && item.run_id === Number(match[1]))));
  });
}

const observe = ({ github }, options) => observeEvidence({ head: other, githubRepository: repo.full_name }, { pr: 12, ...options }, { github });

test('PR source and CI bind to provider head rather than checkout; failures, repeats and prior attempts stay distinct', async (t) => {
  const root = await repository(t, { 'src/example.txt': 'first\nlast\n' });
  const sha = git(root, 'rev-parse', 'HEAD');
  await write(root, 'src/example.txt', 'newer local checkout\n');
  git(root, 'add', 'src/example.txt');
  git(root, 'commit', '-m', 'local change');
  const before = await preservationSnapshot(root);
  const checks = [check(sha), check(sha, 102, 'failure'), { ...check(sha, 103), check_suite: { id: 21 }, name: 'test\u001b' },
    check(sha, 104, null), check(sha, 105, 'skipped'), check(sha, 106, 'neutral')];
  const runs = [workflow(sha, 2), { ...workflow(sha), id: 43, check_suite_id: 21 }];
  const jobs = checks.map((row, i) => job(i === 2 ? runs[1] : runs[0], row, i === 0 || i === 2 ? 1 : 2));
  const collect = ({ github }) => inspectRepository(root, { base: 'main', git: fixtureGit, github,
    evidence: { pr: 12, sources: [{ path: 'src/example.txt', startLine: 2, endLine: 2 }] } });
  const report = await collect(scenario({ sha, checks, runs, jobs }));
  const { evidence, inspection, metadata } = report;
  assert.notEqual(inspection.repository.head, sha);
  assert.equal(evidence.subject.commit, sha);
  assert.equal(evidence.target.state, 'stable');
  assert.equal(evidence.sources[0].freshness, 'current');
  assert.equal(evidence.sources[0].observed.lineCount, 2);
  assert.equal(evidence.checks.state, 'complete');
  assert.equal(evidence.checks.refresh, 'stable');
  assert.deepEqual(evidence.checks.observations.map((item) => [item.execution, item.freshness]), [
    ['success', 'stale'], ['failure', 'current'], ['success', 'current'], ['pending', 'current'], ['not-run', 'current'], ['unknown', 'current'],
  ]);
  const failed = evidence.checks.observations[1];
  assert.deepEqual(failed.reference, { subject: { repository: repo.full_name, commit: sha }, provider: 'github', checkRunId: 102,
    name: 'test', workflowPath: '.github/workflows/checks.yml', runAttempt: 2 });
  assert.deepEqual(failed.observed.workflow, { id: 42, runId: 41, jobId: 702, event: 'pull_request', prAssociation: 'unknown', latestAttempt: 2, recheckedLatestAttempt: 2 });
  assert.equal(failed.binding, 'matched');
  assert.equal(failed.provenance, 'verified');
  assert.equal(failed.correspondence, 'unknown');
  assert.equal(metadata.modelCalls, 0);
  assert.equal(metadata.modelCost, 0);
  assert(!JSON.stringify(report).includes('private payload'));
  const human = renderReport(report);
  assert(human.includes('check 102 | completed/failure (failure)'));
  assert(human.includes('CI collection (associated commit): complete'));
  assert(human.includes('run 41 attempt 2, job 702'));
  assert(human.includes('test\\u{1b}'));
  assert(!human.includes('\u001b'));
  assert(human.includes('does not establish which tree ran'));
  const reversed = await collect(scenario({ sha, checks: [...checks].reverse(), runs: [...runs].reverse(), jobs: [...jobs].reverse() }));
  assert.deepEqual(reversed.evidence, evidence);
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('explicit historical pins and a moving PR head retain the original check and mark it stale', async () => {
  for (const pr of [() => http(pull(other)), (n) => http(pull(n === 1 ? head : other))]) {
    const fixture = scenario({ pr });
    const evidence = await observe(fixture, { commit: head });
    assert.equal(evidence.subject.commit, head);
    assert.equal(evidence.target.current.head, other);
    assert.equal(evidence.checks.observations[0].freshness, 'stale');
    assert.equal(evidence.checks.observations[0].execution, 'success');
    assert.equal(fixture.calls.filter((url) => url.pathname.endsWith('/pulls/12')).length, 2);
  }
  const baseDrift = await observe(scenario({ pr: (n) => http(n === 1 ? pull(head) : { ...pull(head), base: { sha: other, repo } }) }));
  assert.equal(baseDrift.target.state, 'changed');
  assert.equal(baseDrift.checks.observations[0].freshness, 'unknown');
  assert(renderEvidence(baseDrift).includes(`  PR base changed: initial ${base} | rechecked ${other}`));
});

test('same-head rerun and changed check conclusion cannot leave an earlier success current', async () => {
  const rerun = await observe(scenario({ override: (url, n) => n === 2 && url.pathname.endsWith('/actions/runs')
    ? list('workflow_runs', [workflow(head, 2)])
    : null }));
  assert.equal(rerun.checks.refresh, 'changed');
  assert.equal(rerun.checks.observations[0].freshness, 'stale');
  assert.equal(rerun.checks.observations[0].observed.workflow.recheckedLatestAttempt, 2);
  const changed = await observe(scenario({ override: (url, n) => n === 2 && url.pathname.endsWith('/check-runs')
    ? list('check_runs', [check(head, 101, 'failure')])
    : null }));
  assert.equal(changed.checks.state, 'incomplete');
  assert.equal(changed.checks.refresh, 'changed');
  assert.equal(changed.checks.observations[0].freshness, 'unknown');
  const disagreement = await observe(scenario({ jobs: [job(workflow(head), check(head, 101, 'failure'))] }));
  assert.equal(disagreement.checks.observations[0].binding, 'matched');
  assert.equal(disagreement.checks.observations[0].execution, 'unknown');
  assert.equal(disagreement.checks.observations[0].freshness, 'unknown');
  const jobsChanged = await observe(scenario({ override: (url, n) => n === 2 && url.pathname.endsWith('/jobs') ? list('jobs', []) : null }));
  assert.equal(jobsChanged.checks.refresh, 'changed');
  assert.equal(jobsChanged.checks.diagnostics[0].code, 'CI_JOBS_CHANGED_DURING_COLLECTION');
  assert.equal(jobsChanged.checks.observations[0].freshness, 'unknown');
});

test('PR association requires the same provider PR ID, not just number and commit', async () => {
  for (const [pullId, association] of [[pull(head).id, 'reported'], [999, 'unknown']]) {
    const run = { ...workflow(head), pull_requests: [{ ...pull(head), id: pullId }] };
    const { checks } = await observe(scenario({ runs: [run] }));
    assert.equal(checks.observations[0].observed.workflow.prAssociation, association);
    assert.equal(checks.observations[0].freshness, 'current');
  }
});

test('wrong check, job, run or producer identity cannot produce a bound success', async () => {
  const row = job(workflow(head), check(head));
  for (const [input, binding, diagnostic] of [
    [{ checks: [check(other)] }, 'mismatched', 'CHECK_HEAD_MISMATCHED'],
    [{ jobs: [{ ...row, head_sha: other }] }, 'mismatched', 'CHECK_JOB_MISMATCHED'],
    [{ jobs: [{ ...row, run_id: 99, servedFor: 41 }] }, 'mismatched', 'CHECK_JOB_MISMATCHED'],
    [{ jobs: [{ ...row, check_run_url: 'https://api.github.com/repos/wrong/repo/check-runs/101' }] }, 'mismatched', 'CHECK_JOB_MISMATCHED'],
    [{ runs: [{ ...workflow(head), head_repository: { ...repo, id: 999 } }] }, 'mismatched', 'CHECK_WORKFLOW_MISMATCHED'],
    [{ checks: [{ ...check(head), app: { id: 999, slug: 'github-actions' } }] }, 'unknown', 'CHECK_PRODUCER_UNSUPPORTED'],
    [{ checks: [{ ...check(head), app: null }] }, 'unknown', 'CHECK_PRODUCER_UNAVAILABLE'],
    [{ jobs: [{ ...row, run_attempt: undefined }] }, 'unknown', 'CHECK_ATTEMPT_UNAVAILABLE'],
    [{ jobs: [{ ...row, check_run_url: undefined }] }, 'unknown', 'CHECK_ATTEMPT_UNAVAILABLE'],
    [{ jobs: [row, { ...row, id: row.id + 1 }] }, 'unknown', 'CHECK_ATTEMPT_AMBIGUOUS'],
  ]) {
    const { checks } = await observe(scenario(input));
    const observed = checks.observations[0];
    assert.equal(observed.binding, binding, diagnostic);
    assert.equal(observed.diagnostic, diagnostic);
    assert.equal(observed.freshness, 'unknown');
    assert.equal(observed.execution, 'unknown');
  }
});

test('unavailable and mismatched PR metadata do not substitute a local or other repository head', async () => {
  for (const [pr, state] of [
    [() => http({}, 403), 'denied'], [() => http({}, 404), 'unavailable'],
    [() => http({ ...pull(head), number: 17 }), 'mismatched'],
    [() => http({ ...pull(head), head: { sha: head, repo: { ...repo, id: 888 } } }), 'unsupported'],
  ]) {
    const fixture = scenario({ pr });
    const report = await observe(fixture);
    assert.equal(report.subject.commit, null);
    assert.equal(report.target.state, state);
    assert.deepEqual(report.checks.observations, []);
    assert.equal(fixture.calls.length, 1);
  }
  const unreadable = await observe(scenario({ override: (url) => url.pathname.endsWith('/check-runs') ? http({}, 404) : null }));
  assert.equal(unreadable.checks.state, 'unavailable');
  assert.equal(unreadable.checks.diagnostics[0].status, 404);
  assert.deepEqual(unreadable.checks.observations, []);
  const failed = check(head, 101, 'failure');
  const lost = await observe(scenario({ checks: [failed], jobs: [job(workflow(head), failed)], pr: (n) => n === 1 ? http(pull(head)) : http({}, 503) }));
  assert.equal(lost.target.state, 'unavailable');
  assert.equal(lost.checks.observations[0].execution, 'failure');
  assert.equal(lost.checks.observations[0].freshness, 'unknown');
});

test('pagination follows constructed pages and distinguishes complete, missing, duplicate and bounded collections', async () => {
  const first = check(head);
  const second = check(head, 102);
  for (const [respond, state, reason, pages] of [
    [(n) => list('check_runs', [n === 1 ? first : second], 2, n === 1), 'complete', null, 2],
    [() => list('check_runs', [first], 2), 'incomplete', 'page-missing', 1],
    [(n) => list('check_runs', [first], 2, n === 1), 'incomplete', 'identity-invalid-or-duplicate', 2],
    [(n) => list('check_runs', [check(head, n)], 4, true), 'incomplete', 'page-limit', 3],
    [(n) => n === 1 ? list('check_runs', [first], 2, true) : http({}, 403), 'incomplete', 'denied', 2],
  ]) {
    const fixture = fixtureAdapter((url, n) => {
      assert.equal(url.searchParams.get('page'), String(n));
      return respond(n);
    });
    const result = await fixture.github.checkRuns(repo.full_name, head);
    assert.equal(result.state, state);
    assert.equal(result.reason, reason);
    assert.equal(fixture.calls.length, pages);
  }
  const partial = await observe(scenario({ override: (url) => url.pathname.endsWith('/check-runs') ? list('check_runs', [first], 2) : null }));
  assert.equal(partial.checks.state, 'incomplete');
  assert.equal(partial.checks.observations[0].binding, 'matched');
  assert.equal(partial.checks.observations[0].freshness, 'unknown');
  const empty = await observe(scenario({ checks: [], runs: [] }));
  assert.equal(empty.checks.state, 'complete');
  assert.deepEqual(empty.checks.observations, []);
});

test('offline PR mode makes no GitHub call and still allows an explicit local source pin', async (t) => {
  const root = await repository(t);
  const sha = git(root, 'rev-parse', 'HEAD');
  const fixture = fixtureAdapter(() => assert.fail('offline mode must not request GitHub'), { offline: true });
  assert.equal((await observe(fixture)).checks.state, 'not-requested');
  assert.deepEqual(fixture.calls, []);
  const run = (...flags) => execFileSync(process.execPath, ['scripts/inspect.mjs', root, '--offline', ...flags],
    { encoding: 'utf8', timeout: 5000, stdio: 'pipe' });
  const report = JSON.parse(run('--pr', '12', '--commit', sha, '--source', 'README.md:1', '--json'));
  assert.equal(report.evidence.subject.commit, sha);
  assert.equal(report.evidence.sources[0].resolution, 'resolved');
  assert.equal(report.evidence.sources[0].freshness, 'unknown');
  assert.equal(report.evidence.checks.state, 'not-requested');
  assert.throws(() => run('--pr', '1e2'), (error) => error.status === 2);
});
