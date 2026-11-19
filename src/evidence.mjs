import { isSha1 } from './git.mjs';
import { maxSourceReferences, readSourceHead, readSourceReferences } from './source-evidence.mjs';
import { collectChecks, readPullRequestTarget, unavailableChecks } from './ci-evidence.mjs';
import { createGitHubAdapter } from './github.mjs';
import { collectReviews, finaliseReviews, unavailableReviews } from './review-evidence.mjs';
import { groupReviewPaths, readReviewFootprint } from './review-footprint.mjs';

function subjectFreshness(observation, target) {
  if (observation.binding !== 'matched' || observation.resolution !== 'resolved' || !['stable', 'changed'].includes(target.state)) {
    return 'unknown';
  }
  if (observation.reference.subject.commit !== target.current.head) {
    return 'stale';
  }
  return target.state === 'stable' ? 'current' : 'unknown';
}

function localTarget(head) {
  return isSha1(head) ? { state: 'available', snapshot: { head } } : { state: 'unavailable', snapshot: null };
}

function comparison(initial, rechecked, pr) {
  const target = { kind: pr ? 'github-pull-request' : 'local-head', ...(pr ? { number: pr } : {}), initial: initial.snapshot, current: rechecked.snapshot };
  if (!initial.snapshot || !rechecked.snapshot) {
    const gap = initial.snapshot ? rechecked : initial;
    return { ...target, state: gap.state, ...(gap.diagnostic ? { diagnostic: gap.diagnostic, status: gap.status } : {}) };
  }
  if (pr && (initial.snapshot.id !== rechecked.snapshot.id || initial.snapshot.repositoryId !== rechecked.snapshot.repositoryId)) {
    return { ...target, state: 'mismatched', diagnostic: 'PR_IDENTITY_MISMATCHED' };
  }
  return { ...target, state: JSON.stringify(initial.snapshot) === JSON.stringify(rechecked.snapshot) ? 'stable' : 'changed' };
}

function checkFreshness(observation, target, checks) {
  const freshness = subjectFreshness(observation, target);
  if (freshness === 'stale' || (observation.binding === 'matched'
    && observation.observed.workflow.recheckedLatestAttempt > observation.reference.runAttempt)) {
    return 'stale';
  }
  return checks.refresh === 'stable' && checks.state === 'complete' && !observation.diagnostic ? freshness : 'unknown';
}

export async function observeEvidence(repository, request, { readSources = readSourceReferences, readHead = readSourceHead,
  github = createGitHubAdapter() } = {}) {
  const locators = request.sources ?? [];
  if (!Array.isArray(locators) || locators.length > maxSourceReferences) {
    throw new Error('Source reference limit exceeded.');
  }
  const pr = request.pr;
  const remote = repository?.githubRepository ?? null;
  const root = repository?.root ?? null;
  const initial = pr ? await readPullRequestTarget(github, remote, pr) : localTarget(repository?.head);
  const commit = request.commit ?? initial.snapshot?.head;
  const subject = { repository: remote, commit: isSha1(commit) ? commit : null };
  const [sources, checks, reviews, footprint] = await Promise.all([
    readSources(root, subject, locators),
    pr && initial.snapshot && subject.commit ? collectChecks(github, subject, initial.snapshot) : null,
    request.reviews && initial.snapshot && pr ? collectReviews(github, subject, initial.snapshot) : null,
    request.reviews && pr ? readReviewFootprint(root, subject, initial.snapshot, { reportedPathCount: initial.changedFiles }) : null,
  ]);
  let rechecked = initial;
  if (!pr) {
    rechecked = localTarget(root ? await readHead(root) : null);
  } else if (initial.snapshot) {
    rechecked = await readPullRequestTarget(github, remote, pr);
  }
  const target = comparison(initial, rechecked, pr);
  const report = { version: 1, subject, target, sources: sources.map((source) => ({ ...source, freshness: subjectFreshness(source, target) })) };
  if (pr) {
    report.checks = checks
      ? { ...checks, observations: checks.observations.map((item) => ({ ...item, freshness: checkFreshness(item, target, checks) })) }
      : unavailableChecks(initial.snapshot ? 'unavailable' : initial.state, 'CHECK_SUBJECT_UNAVAILABLE', initial.status);
  }
  if (request.reviews && pr) {
    const result = finaliseReviews(reviews ?? unavailableReviews(initial.state, initial.diagnostic, initial.status), subject, target);
    const countChanged = initial.snapshot && rechecked.snapshot && initial.changedFiles !== rechecked.changedFiles;
    const scope = countChanged && footprint.state !== 'unavailable'
      ? { ...footprint, state: 'incomplete', reason: footprint.reason ?? 'pr-path-count-changed',
          gaps: [...footprint.gaps, 'pr-path-count-changed'] }
      : footprint;
    report.reviews = { ...result, footprint: groupReviewPaths({ ...scope, recheckedReportedPathCount: rechecked.changedFiles ?? null },
      report.sources, result.threads, report.checks.observations) };
  }
  return report;
}

export function renderEvidence(evidence) {
  const { subject, target, sources, checks } = evidence;
  const sourceLines = sources.map(({ reference, observed, ...result }) =>
    `  ${reference.path}:${reference.startLine ?? '?'}-${reference.endLine ?? '?'} | ${result.validation}/${result.resolution}/${result.binding}/${result.freshness} | provenance ${result.provenance}`
    + (observed ? ` | blob ${observed.blob}, ${observed.lineCount} lines` : '') + (result.diagnostic ? ` | ${result.diagnostic}` : '')
    + (result.blobSize ? ` (observed ${result.blobSize.bytes} bytes; limit ${result.blobSize.limitBytes} bytes)` : ''));
  const lines = [
    `Evidence (read-only): ${subject.repository ?? 'local repository'} @ ${subject.commit ?? 'unknown'}`,
    `Comparison: ${target.kind}${target.number ? ` #${target.number}` : ''} ${target.state} | initial ${target.initial?.head ?? 'unknown'} | rechecked ${target.current?.head ?? 'unknown'}`,
    ...(target.state === 'changed' && target.initial.base && target.initial.base !== target.current.base
      ? [`  PR base changed: initial ${target.initial.base} | rechecked ${target.current.base}`]
      : []),
    ...(target.diagnostic ? [`  ${target.diagnostic}${target.status ? ` (HTTP ${target.status})` : ''}`] : []),
    'Selected file ranges (committed files):',
    'Files and line numbers explicitly selected when generating this report.',
    ...(sourceLines.length ? sourceLines : ['  None requested.']),
    'Source provenance describes local Git object verification; publication to GitHub is unverified.',
    'Source has no execution outcome.',
  ];
  if (checks) {
    lines.push(`GitHub CI collection (associated commit): ${checks.state}; refresh ${checks.refresh}`);
    for (const { reference, observed, ...result } of checks.observations) {
      const workflow = observed.workflow;
      lines.push(`  ${reference.name ?? 'Unnamed'} | check ${reference.checkRunId} | ${observed.status ?? 'unknown'}/${observed.conclusion ?? 'none'} (${result.execution})`
        + ` | ${result.resolution}/${result.binding}/${result.freshness} | ${observed.producer.slug ?? 'producer unknown'} app ${observed.producer.id ?? '?'} (${result.provenance})`
        + (observed.commit && observed.commit !== reference.subject.commit ? ` | reported head ${observed.commit}` : '')
        + (workflow ? ` | ${reference.workflowPath} #${workflow.id}, run ${workflow.runId} attempt ${reference.runAttempt}, job ${workflow.jobId}; PR association ${workflow.prAssociation}` : '')
        + (workflow?.recheckedLatestAttempt > reference.runAttempt ? `; rechecked attempt ${workflow.recheckedLatestAttempt}` : '')
        + (result.diagnostic ? ` | ${result.diagnostic}` : ''));
    }
    if (!checks.observations.length) {
      lines.push('  No check runs observed in this collection; required checks and execution coverage are unassessed.');
    }
    for (const gap of checks.diagnostics) {
      lines.push(`  ${gap.code} (${gap.state}${gap.reason ? `: ${gap.reason}` : ''})${gap.status ? ` HTTP ${gap.status}` : ''}${gap.runId ? ` run ${gap.runId}` : ''}`);
    }
    lines.push('GitHub head association does not establish which tree ran or whether a check is required.');
  }
  return [...lines, 'Behavioural correspondence is unknown; no gate or acceptance assessed.'];
}
