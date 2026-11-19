import { changeCategories } from './change-purpose.mjs';
import { isSha1 } from './git.mjs';

const comparePath = (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
const count = (value, noun) => `${value} ${noun}${value === 1 ? '' : 's'}`;
const labels = { 'source': 'Application code', 'tests': 'Tests and fixtures', 'policy-intent': 'Policy and decision candidates' };
const categoryLabel = (id) => labels[id] ?? changeCategories.find((category) => category.id === id)?.label ?? 'Unclassified';
const note = (text, tone = 'neutral', link = null) => ({ text, tone, link });

export function pullRequestLink(repository, number) {
  return typeof repository === 'string' && /^[\w-]+\/[\w.-]+$/.test(repository)
    && repository.split('/').every((part) => part !== '.' && part !== '..')
    && Number.isSafeInteger(number) && number > 0
    ? `https://github.com/${repository}/pull/${number}`
    : null;
}

function fileLink(pr, footprint, file) {
  const commit = file.status === 'D' ? footprint.mergeBase : footprint.head;
  if (!pr || !isSha1(commit) || /[\\\p{Cc}\p{Cf}]/u.test(file.path)
    || file.path.split('/').some((part) => !part || part === '.' || part === '..')) {
    return null;
  }
  const repositoryUrl = pr.slice(0, pr.lastIndexOf('/pull/'));
  return `${repositoryUrl}/blob/${commit}/${file.path.split('/').map(encodeURIComponent).join('/')}`;
}

function ciNotes(checks) {
  if (!checks.observations.length) {
    return [note('No CI checks observed. Whether checks ran is unknown.', 'unknown')];
  }
  const outcomes = [['success', 'succeeded'], ['failure', 'failed'], ['pending', 'pending'], ['not-run', 'did not run'], ['unknown', 'unknown execution']]
    .flatMap(([state, label]) => {
      const n = checks.observations.filter((check) => check.execution === state).length;
      return n ? [`${n} ${label}`] : [];
    });
  const failed = checks.observations.some((check) => check.execution === 'failure');
  const uncertain = checks.state !== 'complete' || checks.refresh !== 'stable'
    || checks.observations.some((check) => check.execution !== 'success' || check.freshness !== 'current');
  const cancelled = checks.observations.filter((check) => check.observed.conclusion === 'cancelled').length;
  const summary = checks.observations.every((check) => check.execution === 'success')
    ? `${count(checks.observations.length, 'observed CI check')} succeeded.`
    : `${count(checks.observations.length, 'observed CI check')} · ${outcomes.join(', ')}.`;
  return [note(summary
    + (cancelled ? ` GitHub reported ${cancelled} cancelled.` : ''), failed ? 'attention' : uncertain ? 'unknown' : 'positive')];
}

function reviewNotes(reviews, subject, target) {
  const clean = target.state === 'stable' && target.current?.head === subject.commit && reviews.state === 'complete' && reviews.refresh === 'stable'
    && reviews.observations.find((review) => review.mechanism === 'codex-receipt' && review.provenance === 'verified'
      && review.freshness === 'current' && review.commit === subject.commit && review.findingDisposition === 'reported-clean');
  const notes = [clean
    ? note('Codex reported no findings on this head.', 'positive', clean.link)
    : note('A clean Codex review on this head could not be verified.', 'unknown')];
  const open = reviews.threads.filter((thread) => thread.state !== 'resolved');
  const resolved = reviews.threads.filter((thread) => thread.state === 'resolved');
  const historical = resolved.filter((thread) => thread.freshness === 'stale').length;
  const current = resolved.filter((thread) => thread.freshness === 'current').length;
  if (open.length) {
    notes.push(note(`${count(open.length, 'review thread')} open or uncertain. Includes current and earlier commits.`, 'attention'));
  }
  if (resolved.length) {
    notes.push(note(`${count(resolved.length, 'review thread')} marked resolved`
      + (historical === resolved.length
        ? ' on earlier commits'
        : ` (${current} on this head, ${historical} on earlier commits, ${resolved.length - current - historical} with an unconfirmed commit)`)
      + '. Remediation remains unverified.', 'unknown'));
  }
  for (const [freshness, label] of [['current', 'this head'], ['stale', 'earlier commits'], ['unknown', 'an unconfirmed commit']]) {
    const concerns = reviews.observations.filter((review) => review.freshness === freshness
      && (review.findingDisposition === 'changes-requested' || review.hasUnresolvedFindings || review.completion === 'pending'));
    if (concerns.length) {
      notes.push(note(`${count(concerns.length, 'review record')} on ${label} request changes, report outstanding findings or remain pending.`, 'attention'));
    }
  }
  return notes;
}

export function reviewOverview({ subject, target, sources, checks, reviews }, diagnostics = []) {
  const footprint = reviews.footprint;
  const { totals } = footprint;
  const pr = pullRequestLink(subject.repository, target.number);
  const files = footprint.areas.flatMap((area) => area.files);
  const measured = files.filter((file) => file.lines.reason === null)
    .sort((a, b) => b.lines.additions + b.lines.deletions - a.lines.additions - a.lines.deletions || comparePath(a, b));
  const describeFile = (file) => ({ ...file, label: categoryLabel(file.category), link: fileLink(pr, footprint, file) });
  const categories = footprint.categories.map((category) => ({ ...category, label: categoryLabel(category.id),
    share: totals.additions > 0 && category.additions !== null ? 100 * category.additions / totals.additions : null }))
    .sort((a, b) => (b.additions ?? -1) - (a.additions ?? -1) || comparePath({ path: a.id }, { path: b.id }));
  const controls = files.filter((file) => ['policy-intent', 'configuration', 'ci-infrastructure'].includes(file.category)).sort(comparePath);
  const gaps = diagnostics.filter((diagnostic) => diagnostic.severity !== 'info').map((diagnostic) =>
    diagnostic.code === 'WORKTREE_DIRTY'
      ? 'Repository inventory includes uncommitted edits. Change measurements use the pinned commits.'
      : `Repository inspection ${diagnostic.code}${diagnostic.path ? ' (' + diagnostic.path + ')' : ''}: ${diagnostic.message}`);
  if (target.state !== 'stable' || subject.commit !== target.current?.head) {
    gaps.push('The selected commit or PR could not be confirmed current. Check the comparison details.');
  }
  if (footprint.state !== 'complete') {
    gaps.push(`The file comparison is ${footprint.state}. ${count(files.length, 'file')} listed; the full change may be larger.`);
  }
  if (footprint.gaps.includes('pr-path-count-mismatch') || footprint.gaps.includes('pr-path-count-changed')) {
    gaps.push('The local file count differs from GitHub or changed during collection.');
  }
  if (totals.unknownLineFiles) {
    gaps.push(`Line counts are unknown for ${count(totals.unknownLineFiles, 'listed file')}. These files remain in the complete listing.`);
  }
  if (checks.state !== 'complete' || checks.refresh !== 'stable') {
    gaps.push('CI collection is incomplete or changed. Some check results may be missing or outdated.');
  }
  const nonCurrent = checks.observations.filter((check) => check.freshness !== 'current').length;
  if (nonCurrent) {
    gaps.push(`${count(nonCurrent, 'check result')} could not be confirmed current for this PR head.`);
  }
  if (reviews.state !== 'complete' || reviews.refresh !== 'stable') {
    gaps.push('Review collection is incomplete or changed. Some findings or review records may be missing or outdated.');
  }
  const found = sources.filter((source) => source.resolution === 'resolved' && source.binding === 'matched').length;
  if (found !== sources.length) {
    gaps.push(`${found} of ${sources.length} requested file ranges were located. Inspect the unresolved requests in the evidence details.`);
  }
  return {
    title: `${subject.repository ?? 'Repository unknown'} · PR #${target.number}`, pr, diff: pr ? pr + '/files' : null,
    commit: isSha1(subject.commit) ? subject.commit.slice(0, 7) : 'unknown',
    fileCount: footprint.pathCount, comparisonState: footprint.state, totals, partial: footprint.state !== 'complete' || totals.unknownLineFiles > 0,
    categories, files: files.map(describeFile), largest: measured.slice(0, 4).map(describeFile), controls: controls.slice(0, 3).map(describeFile),
    otherControls: Math.max(0, controls.length - 3),
    observed: [...ciNotes(checks), ...reviewNotes(reviews, subject, target)],
    gaps: [...new Set(gaps)],
    judgement: 'Behavioural correctness has not been assessed. Check the changes against the requirements.',
    requested: sources.length ? `${found} of ${sources.length} explicitly requested file ranges located at the selected commit.` : 'No file ranges were explicitly requested.',
  };
}

export function renderOverview(evidence, diagnostics) {
  const overview = reviewOverview(evidence, diagnostics);
  const scale = (item) => item.additions === null ? 'line counts unknown' : `+${item.additions} / −${item.deletions}`;
  const file = (item) => `  ${item.path} · ${item.label} · ${scale(item.lines)}${item.status === 'D' ? ' · before deletion' : ''}`
    + (item.link ? ` — ${item.link}` : '');
  return [
    overview.title + (overview.pr ? ` — ${overview.pr}` : ''),
    `Selected commit ${overview.commit} · ${overview.fileCount ?? 'Unknown'} changed files · ${scale(overview.totals)}${overview.partial ? ' measured' : ''}`,
    'Committed changes from the local merge base to the selected head.',
    ...overview.gaps.map((gap) => `  ${gap}`),
    'Where changes are',
    ...overview.categories.map((category) => `  ${category.label} · ${count(category.files, 'file')} · ${scale(category)}`
      + (overview.partial ? ' measured' : '')
      + (category.unknownLineFiles ? ` · ${count(category.unknownLineFiles, 'file')} without line counts` : '')
      + (category.share !== null ? ` · ${category.share > 0 && category.share < 1 ? '<1' : Math.round(category.share)}% of measured additions` : '')),
    'Observed checks and reviews',
    ...overview.observed.map((item) => `  ${item.text}${item.link ? ` — ${item.link}` : ''}`),
    'Needs human judgement',
    `  ${overview.judgement}`,
    'Starting points by change volume',
    ...overview.largest.map(file),
    ...(overview.controls.length ? ['Policy and configuration touchpoints', ...overview.controls.map(file)] : []),
    ...(overview.otherControls ? [`  ${overview.otherControls} more touchpoints in the complete HTML/JSON listing.`] : []),
    'Requested file ranges',
    `  ${overview.requested} Behavioural relevance remains unassessed.`,
    'All listed files, provenance and review history are available in the HTML and JSON reports.',
  ];
}
