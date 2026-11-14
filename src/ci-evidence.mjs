import { isSha1 } from './git.mjs';
import { isGitHubId } from './github.mjs';

// Public github.com Actions app, calibrated against the real #12 check runs.
const actionsAppId = 15368;
const id = (value) => isGitHubId(value) ? value : null;
const sha = (value) => isSha1(value) ? value : null;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : null;
const repoName = (value) => text(value)?.toLowerCase() ?? null;
const noResult = { state: 'unavailable', status: null, reason: 'adapter-unavailable', rows: [] };

export async function readPullRequestTarget(github, repository, number) {
  const response = await github.pullRequest?.(repository, number) ?? noResult;
  const stop = (state, diagnostic) => ({ state, diagnostic, status: response.status, snapshot: null });
  if (response.state !== 'available') {
    return stop(response.state, 'PR_METADATA_UNAVAILABLE');
  }
  const pr = response.body;
  const baseRepo = repoName(pr?.base?.repo?.full_name);
  const headRepo = repoName(pr?.head?.repo?.full_name);
  const repoId = id(pr?.base?.repo?.id);
  const headRepoId = id(pr?.head?.repo?.id);
  if (!id(pr?.id) || !id(pr.number) || !repoId || !baseRepo || !sha(pr.head?.sha) || !sha(pr.base?.sha)) {
    return stop('unavailable', 'PR_METADATA_INVALID');
  }
  if (pr.number !== number || baseRepo !== repository) {
    return stop('mismatched', 'PR_IDENTITY_MISMATCHED');
  }
  if (headRepo !== baseRepo || headRepoId !== repoId) {
    return stop('unsupported', 'PR_HEAD_REPOSITORY_UNSUPPORTED');
  }
  const changedFiles = Number.isSafeInteger(pr.changed_files) && pr.changed_files >= 0 ? pr.changed_files : null;
  return { state: 'available', diagnostic: null, status: response.status, changedFiles,
    snapshot: { id: pr.id, number: pr.number, repositoryId: repoId, base: pr.base.sha, head: pr.head.sha } };
}

const checkIdentity = (row) => ({ checkRunId: row.id, commit: sha(row.head_sha), name: text(row.name), suiteId: id(row.check_suite?.id),
  status: text(row.status), conclusion: text(row.conclusion), startedAt: text(row.started_at), completedAt: text(row.completed_at),
  producer: { id: id(row.app?.id), slug: text(row.app?.slug) } });

function workflowIdentity(row, subject, pr) {
  const links = Array.isArray(row.pull_requests) ? row.pull_requests : [];
  return { runId: row.id, workflowId: id(row.workflow_id), workflowPath: text(row.path), latestAttempt: id(row.run_attempt),
    suiteId: id(row.check_suite_id), commit: sha(row.head_sha), repository: repoName(row.repository?.full_name),
    repositoryId: id(row.repository?.id), headRepository: repoName(row.head_repository?.full_name), headRepositoryId: id(row.head_repository?.id),
    event: text(row.event), prAssociation: links.some((link) => link?.id === pr.id && link.number === pr.number && link.head?.sha === subject.commit
      && link.base?.repo?.id === pr.repositoryId && link.head?.repo?.id === pr.repositoryId)
      ? 'reported'
      : 'unknown' };
}

function workflowBinding(run, subject, pr) {
  if ((run.commit && run.commit !== subject.commit) || (run.repository && run.repository !== subject.repository)
    || (run.headRepository && run.headRepository !== subject.repository) || (run.repositoryId && run.repositoryId !== pr.repositoryId)
    || (run.headRepositoryId && run.headRepositoryId !== pr.repositoryId)) {
    return 'mismatched';
  }
  return run.commit && run.repository && run.repositoryId && run.headRepository && run.headRepositoryId
    && run.workflowId && run.suiteId && run.latestAttempt && /^\.github\/workflows\/[^/\r\n]+\.ya?ml$/.test(run.workflowPath ?? '')
    ? 'matched'
    : 'unknown';
}

function jobIdentity(row) {
  const link = /^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)\/check-runs\/([1-9]\d*)$/.exec(row.check_run_url ?? '');
  return { jobId: row.id, runId: id(row.run_id), attempt: id(row.run_attempt), commit: sha(row.head_sha),
    checkRunId: link && link[0] === row.check_run_url ? id(Number(link[2])) : null,
    checkRepository: link?.[1].toLowerCase() ?? null, status: text(row.status), conclusion: text(row.conclusion) };
}

function executionFor({ status, conclusion }) {
  if (status === 'completed') {
    if (conclusion === 'success') {
      return 'success';
    }
    if (['failure', 'timed_out', 'startup_failure'].includes(conclusion)) {
      return 'failure';
    }
    if (conclusion === 'skipped') {
      return 'not-run';
    }
  } else if (!conclusion && ['queued', 'in_progress', 'requested', 'waiting', 'pending', 'expected'].includes(status)) {
    return 'pending';
  }
  return 'unknown';
}

const actionsCheck = ({ producer }) => producer.id === actionsAppId && producer.slug === 'github-actions';

function observeCheck(check, subject, runs, candidates, refreshed) {
  const observation = {
    type: 'check',
    reference: { subject, provider: 'github', checkRunId: check.checkRunId, name: check.name, workflowPath: null, runAttempt: null },
    observed: { ...check, workflow: null },
    validation: 'valid', resolution: 'unavailable', binding: 'unknown', freshness: 'unknown', execution: 'unknown',
    provenance: 'unverified', correspondence: 'unknown', diagnostic: null,
  };
  const stop = (diagnostic, fields = {}) => ({ ...observation, ...fields, diagnostic });
  if (check.commit && check.commit !== subject.commit) {
    return stop('CHECK_HEAD_MISMATCHED', { resolution: 'resolved', binding: 'mismatched' });
  }
  if (!check.commit || !check.name) {
    return stop('CHECK_METADATA_UNAVAILABLE');
  }
  if (!check.producer.id || !check.producer.slug) {
    return stop('CHECK_PRODUCER_UNAVAILABLE');
  }
  if (!actionsCheck(check)) {
    return stop('CHECK_PRODUCER_UNSUPPORTED', { validation: 'unsupported', resolution: 'resolved' });
  }
  if (!check.suiteId) {
    return stop('CHECK_METADATA_UNAVAILABLE');
  }
  if (candidates.length > 1) {
    return stop('CHECK_ATTEMPT_AMBIGUOUS', { resolution: 'ambiguous' });
  }
  const candidate = candidates[0];
  if (!candidate) {
    return runs.some((run) => run.suiteId === check.suiteId && run.binding === 'mismatched')
      ? stop('CHECK_WORKFLOW_MISMATCHED', { binding: 'mismatched' })
      : stop('CHECK_ATTEMPT_UNAVAILABLE');
  }
  const { job, run } = candidate;
  if (job.checkRepository !== subject.repository || (job.runId && job.runId !== run.runId) || (job.commit && job.commit !== subject.commit)
    || check.suiteId !== run.suiteId || (job.attempt && job.attempt > run.latestAttempt)) {
    return stop('CHECK_JOB_MISMATCHED', { binding: 'mismatched' });
  }
  if (!job.attempt || !job.runId || !job.commit) {
    return stop('CHECK_ATTEMPT_UNAVAILABLE');
  }
  const next = refreshed.find((row) => row.runId === run.runId && row.binding === 'matched'
    && row.workflowId === run.workflowId && row.workflowPath === run.workflowPath && row.suiteId === run.suiteId);
  observation.reference.workflowPath = run.workflowPath;
  observation.reference.runAttempt = job.attempt;
  observation.observed.workflow = { id: run.workflowId, runId: run.runId, jobId: job.jobId, event: run.event,
    prAssociation: run.prAssociation, latestAttempt: run.latestAttempt, recheckedLatestAttempt: next?.latestAttempt ?? null };
  const agrees = job.status === check.status && job.conclusion === check.conclusion;
  if (!agrees) {
    observation.observed.jobOutcome = { status: job.status, conclusion: job.conclusion };
  }
  return { ...observation, resolution: 'resolved', binding: 'matched', provenance: 'verified',
    execution: agrees ? executionFor(check) : 'unknown', diagnostic: agrees ? null : 'CHECK_EXECUTION_INCONSISTENT' };
}

export function unavailableChecks(state, diagnostic, status = null) {
  return { state, refresh: 'not-attempted', observations: [], diagnostics: [{ code: diagnostic, state, status }] };
}

export async function collectChecks(github, subject, pr) {
  const { repository, commit } = subject;
  async function snapshot() {
    const [checks, workflows] = await Promise.all([
      github.checkRuns?.(repository, commit) ?? noResult, github.workflowRuns?.(repository, commit) ?? noResult,
    ]);
    const byId = (a, b) => a.id - b.id;
    return { checks: { ...checks, rows: [...checks.rows].sort(byId).map(checkIdentity) },
      workflows: { ...workflows, rows: [...workflows.rows].sort(byId).map((row) => {
        const run = workflowIdentity(row, subject, pr);
        return { ...run, binding: workflowBinding(run, subject, pr) };
      }) } };
  }
  async function readJobs(runs) {
    return Promise.all(runs.filter((run) => run.binding === 'matched').map(async (run) => {
      const result = await github.workflowJobs?.(repository, run.runId) ?? noResult;
      return { run, result: { ...result, rows: result.rows.map(jobIdentity).sort((a, b) => a.jobId - b.jobId) } };
    }));
  }
  const first = await snapshot();
  const diagnostics = [];
  function recordGap(code, result, runId) {
    if (result.state !== 'complete') {
      diagnostics.push({ code, state: result.state, reason: result.reason, status: result.status, ...(runId ? { runId } : {}) });
    }
  }
  recordGap('CHECK_RUN_COLLECTION_INCOMPLETE', first.checks);
  recordGap('WORKFLOW_RUN_COLLECTION_INCOMPLETE', first.workflows);
  const suites = new Set(first.checks.rows.filter((check) => actionsCheck(check) && check.commit === commit && check.suiteId).map((check) => check.suiteId));
  const relevant = first.workflows.rows.filter((run) => suites.has(run.suiteId));
  const jobs = await readJobs(relevant);
  const byCheckId = new Map();
  for (const { run, result } of jobs) {
    recordGap('WORKFLOW_JOB_COLLECTION_INCOMPLETE', result, run.runId);
    for (const job of result.rows) {
      if (job.checkRunId) {
        const existing = byCheckId.get(job.checkRunId) ?? [];
        existing.push({ job, run });
        byCheckId.set(job.checkRunId, existing);
      }
    }
  }
  let refresh = 'not-attempted';
  let latest = [];
  if (first.checks.state === 'complete' && first.workflows.state === 'complete') {
    const second = await snapshot();
    recordGap('CHECK_RUN_REFRESH_INCOMPLETE', second.checks);
    recordGap('WORKFLOW_RUN_REFRESH_INCOMPLETE', second.workflows);
    if (second.workflows.state === 'complete') {
      latest = second.workflows.rows;
    }
    if (second.checks.state !== 'complete' || second.workflows.state !== 'complete') {
      refresh = 'unavailable';
    } else if (JSON.stringify(first.checks.rows) !== JSON.stringify(second.checks.rows)
      || JSON.stringify(first.workflows.rows) !== JSON.stringify(second.workflows.rows)) {
      refresh = 'changed';
      diagnostics.push({ code: 'CI_CHANGED_DURING_COLLECTION', state: 'changed' });
    } else if (jobs.some(({ result }) => result.state !== 'complete')) {
      refresh = 'unavailable';
    } else {
      // A check/attempt can stay unchanged while its corroborating job changes
      // or disappears. Re-read jobs only when the rest of the snapshot agrees.
      const refreshedJobs = await readJobs(relevant);
      for (const { run, result } of refreshedJobs) {
        recordGap('WORKFLOW_JOB_REFRESH_INCOMPLETE', result, run.runId);
      }
      const identities = (entries) => JSON.stringify(entries.map(({ run, result }) => [run.runId, result.rows]));
      if (refreshedJobs.some(({ result }) => result.state !== 'complete')) {
        refresh = 'unavailable';
      } else if (identities(jobs) !== identities(refreshedJobs)) {
        refresh = 'changed';
        diagnostics.push({ code: 'CI_JOBS_CHANGED_DURING_COLLECTION', state: 'changed' });
      } else {
        refresh = 'stable';
      }
    }
  }
  const observations = first.checks.rows.map((check) => observeCheck(check, subject, relevant, byCheckId.get(check.checkRunId) ?? [], latest));
  return { state: first.checks.state !== 'complete' && !observations.length ? first.checks.state : diagnostics.length ? 'incomplete' : 'complete',
    refresh, observations, diagnostics };
}
