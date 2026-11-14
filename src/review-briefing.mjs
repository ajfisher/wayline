import { changeCategories } from './change-purpose.mjs';

const row = (text, link = null) => ({ text, link });
const show = (value) => value ?? 'unknown';
const terminalPathLimit = 40;

function currencyCounts(records) {
  const current = records.filter((record) => record.freshness === 'current').length;
  const historical = records.filter((record) => record.freshness === 'stale').length;
  return `${current} current-head, ${historical} historical, ${records.length - current - historical} with unknown currency`;
}

function ciCoverage({ state, refresh, observations }) {
  if (!observations.length) {
    return 'No CI checks observed; execution coverage is unknown.';
  }
  const outcomes = [['success', 'successful'], ['failure', 'failed'], ['pending', 'pending'], ['not-run', 'not run'], ['unknown', 'unknown execution']]
    .flatMap(([execution, label]) => {
      const count = observations.filter((check) => check.execution === execution).length;
      return count ? [`${count} ${label}`] : [];
    });
  const nonCurrent = observations.filter((check) => check.freshness !== 'current').length;
  const cancelled = observations.filter((check) => check.observed.conclusion === 'cancelled').length;
  return `CI checks observed: ${observations.length} (${outcomes.join(', ')}).`
    + (cancelled ? ` GitHub reported ${cancelled} cancelled.` : '')
    + (nonCurrent ? ` ${nonCurrent} with stale or unknown currency.` : '')
    + (state !== 'complete' || refresh !== 'stable' ? ' Outcomes are partial; execution coverage is unknown.' : '');
}

function reviewRow(review) {
  const identity = review.actor;
  const who = `${show(identity.login)} (${show(identity.type)}, actor ${show(identity.id)}${identity.appId ? `, app ${identity.appId}` : ''})`;
  const format = review.formatVersion ? ` v${review.formatVersion}` : '';
  const subject = `${show(review.commit)}${review.reportedPrefix ? `; reported prefix ${review.reportedPrefix}` : ''}`;
  const provenance = review.mechanism === 'codex-summary'
    ? `${review.provenance} App-origin status; later editor unverified`
    : `${review.provenance} provenance`;
  return row(`${review.mechanism}${format} ${review.id} — ${who}${identity.relation ? `, ${identity.relation}` : ''}`
    + ` | ${review.state ?? 'receipt'} / ${review.completion} / ${review.findingDisposition}`
    + ` | ${provenance}; ${review.freshness}, ${review.subjectRelation} subject (${subject})`
    + ` | ${review.submittedAt ?? review.createdAt ?? 'time unknown'}${review.updatedAt ? `; updated ${review.updatedAt}` : ''}; edit ${review.edit}`
    + (review.lastEditedAt ? ` at ${review.lastEditedAt}` : '')
    + (review.excerpt ? ` | ${review.excerpt}` : '')
    + (review.corroboratedBy ? ` | corroborating summary ${review.corroboratedBy}` : '')
    + (review.diagnostic ? ` | ${review.diagnostic}` : ''), review.link);
}

function threadRow(thread) {
  const root = thread.comments.find((comment) => comment.id === thread.rootCommentId);
  const location = thread.outdated || !thread.line ? `original line ${show(thread.originalLine)}` : `line ${thread.line}`;
  const details = thread.comments.filter((comment) => comment !== root).map((comment) => row(
    `${root ? 'Reply' : 'Observed comment'} ${comment.id} — ${show(comment.actor.login)}: ${comment.excerpt || '(no excerpt)'}; review ${show(comment.reviewId)}`
    + ` at ${show(comment.reviewedCommit)}, edit ${comment.edit}`, comment.link));
  return { ...row(`${thread.state.toUpperCase()} ${thread.path ?? '(path unknown)'} (${location}, ${show(thread.diffSide)}) — ${thread.id}`
    + ` | ${thread.freshness}; ${thread.outdated === null ? 'anchor unknown' : thread.outdated ? 'outdated anchor' : 'anchor not marked outdated'}`
    + (root
      ? ` | ${show(root.actor.login)}: ${root.excerpt || '(no excerpt)'} | review ${show(root.reviewId)} at ${show(thread.reviewedCommit)}; comment ${root.id}, edit ${root.edit}`
      : ' | root comment unavailable; see observed comments')
    + (root?.originalCommit && root.anchorCommit && root.originalCommit !== root.anchorCommit ? ` | anchor remapped from ${root.originalCommit} to ${root.anchorCommit}` : '')
    + ` | ${thread.comments.length}/${show(thread.commentCount)} comments observed; disposition unknown`
    + (thread.state === 'resolved' ? `; resolved by ${show(thread.resolvedBy)}, remediation unverified` : ''), thread.link), details, detailLabel: root ? 'Replies' : 'Observed comments' };
}

function lineScale({ additions, deletions, unknownLineFiles }, partial) {
  if (additions === null) {
    return unknownLineFiles ? `line counts unknown for ${unknownLineFiles}` : 'line counts unknown';
  }
  return `+${additions}/−${deletions}${partial || unknownLineFiles ? ' measured' : ''}`
    + (unknownLineFiles ? `; line counts unknown for ${unknownLineFiles}` : '');
}

function fileRow(file) {
  const { lines, roles, threadIds, sourceRanges, checkRunIds } = file;
  return row(`${file.status} ${file.path} · ${lines.reason ? `lines unknown (${lines.reason})` : `+${lines.additions}/−${lines.deletions}`}`
    + (roles.length ? ` [${roles.join(', ')}]` : '')
    + (threadIds.length ? ` · same path threads ${threadIds.join(', ')}` : '')
    + (sourceRanges.length ? ` · source lines ${sourceRanges.map(([start, end]) => `${start}–${end}`).join(', ')}` : '')
    + (checkRunIds.length ? ` · workflow checks ${checkRunIds.join(', ')}` : '')
    + (!threadIds.length && !sourceRanges.length && !checkRunIds.length ? ' · no path links observed' : ''));
}

function changeRows(footprint, sources, target) {
  const { totals, categories, state, mergeBase, pathCount, reportedPathCount, unsupportedPathCount } = footprint;
  const captured = totals.files;
  const truncated = pathCount === null || captured !== pathCount;
  const partial = state !== 'complete';
  const resolved = sources.filter((source) => source.resolution === 'resolved' && source.binding === 'matched').length;
  const files = footprint.areas.flatMap((area) => area.files);
  const unknownReasons = [...new Set(files.map((file) => file.lines.reason).filter(Boolean))];
  const rows = [
    row(pathCount === null
      ? `Local change comparison ${state}; path count unknown.`
      : `${pathCount} changed path(s) locally · ${lineScale(totals, partial)}`
        + (truncated ? ` · ${pathCount - captured} uncaptured; their line counts are unknown` : '') + '.'),
    row(`Path comparison ${state} · PR base ${show(footprint.base)} · local merge base ${show(mergeBase)} → selected head ${show(footprint.head)}.`
      + (target.state === 'stable' ? '' : ' The selected comparison is not confirmed current.')
      + ' Renames appear as a deletion and an addition.'),
    row(`GitHub PR file count: ${show(reportedPathCount)}`
      + (footprint.gaps.includes('pr-path-count-changed') ? ` initially, ${show(footprint.recheckedReportedPathCount)} at recheck` : '') + '.'
      + (footprint.gaps.length ? ` Comparison gaps: ${footprint.gaps.join(', ')}.` : '')
      + (unsupportedPathCount ? ` ${unsupportedPathCount} path(s) could not be decoded as UTF-8.` : '')),
    ...(unknownReasons.length ? [row(`Line measurement gaps: ${unknownReasons.join(', ')}.`)] : []),
    row(sources.length
      ? `Source references: ${resolved}/${sources.length} requested resolved and matched.`
      : 'Source references: none requested.'),
    row(captured
      ? `Same-path evidence links on ${totals.linkedFiles}/${captured} captured path(s) · paths with source references: ${totals.sourceLinkedFiles}, workflow checks: ${totals.checkLinkedFiles}, review threads of any currency: ${totals.reviewLinkedFiles} · ${totals.unlinkedFiles} without links.`
      : 'No captured changed paths for path-link counts.'),
    row('Volume and categories guide navigation. Path links show associations. Behavioural impact, evidence correspondence and remediation are unassessed.'),
  ];
  // Keep the first 40 paths in the original area order, independent of
  // category, line counts and links. Render their category summaries first.
  const terminalPaths = new Set(files.slice(0, terminalPathLimit).map(({ path }) => path));
  const paths = [];
  for (const { id, label } of changeCategories) {
    const category = categories.find((group) => group.id === id);
    if (!category) {
      continue;
    }
    const grouped = files.filter((file) => file.category === id);
    const details = grouped.map((file) => ({ ...fileRow(file), terminal: terminalPaths.has(file.path) }));
    const omitted = details.filter((detail) => !detail.terminal).length;
    const share = totals.additions > 0 && category.additions > 0
      ? ` (${Math.round(100 * category.additions / totals.additions)}% of ${partial || totals.unknownLineFiles ? 'measured ' : ''}additions)`
      : '';
    rows.push(row(`${label} — ${category.files} path(s) · ${lineScale(category, partial)}${share} · ${category.unlinkedFiles} without links`));
    paths.push({ ...row(label), details, detailLabel: 'Changed paths', omitted });
  }
  if (footprint.unlinkedThreadIds.length) {
    rows.push(row(`${footprint.unlinkedThreadIds.length} thread(s) have no captured path match. See their thread entries.`));
  }
  return [{ title: 'Change distribution and evidence links', rows },
    ...(paths.length ? [{ title: 'Changed paths by purpose', rows: paths }] : [])];
}

export function reviewBriefing({ subject, target, sources, reviews, checks }) {
  const open = reviews.threads.filter((thread) => thread.state !== 'resolved');
  const resolved = reviews.threads.filter((thread) => thread.state === 'resolved');
  const current = reviews.observations.filter((review) => review.freshness === 'current');
  const clean = current.filter((review) => review.mechanism === 'codex-receipt' && review.provenance === 'verified' && review.findingDisposition === 'reported-clean');
  const concerns = reviews.observations.filter((review) => review.findingDisposition === 'changes-requested' || review.hasUnresolvedFindings || review.completion === 'pending');
  const otherReviews = [...current, ...reviews.observations.filter((review) => review.freshness !== 'current')]
    .filter((review) => !concerns.includes(review));
  const failures = checks.observations.filter((check) => check.execution === 'failure');
  const { footprint } = reviews;
  const attention = [
    row(`Selected ${subject.repository ?? 'repository unknown'} PR #${target.number} @ ${show(subject.commit)}`),
    row(`PR comparison ${target.state} · initial head ${show(target.initial?.head)} · rechecked ${show(target.current?.head)}`
      + (target.initial?.base !== target.current?.base ? ` · base ${show(target.initial?.base)} → ${show(target.current?.base)}` : '')),
    row(`Review collection ${reviews.state}; recheck ${reviews.refresh}. CI collection ${checks.state}; recheck ${checks.refresh}.`),
    row(ciCoverage(checks)),
    row(`Review records observed: ${currencyCounts(reviews.observations)}.`),
    row(`Review threads observed: ${currencyCounts(reviews.threads)}. ${open.length} open or uncertain; ${resolved.length} marked resolved by GitHub.`
      + (resolved.length ? ' Remediation unverified.' : '')),
    row(`Verified clean Codex receipts on the current head: ${clean.length}. Behavioural acceptance is unassessed.`),
  ];
  const issues = [
    ...concerns.map(reviewRow),
    ...failures.map((check) => row(`CI failure: ${show(check.reference.name)} #${check.reference.checkRunId} (${check.freshness}; ${show(check.observed.conclusion)}).`)),
    ...reviews.diagnostics.map((gap) => row(`${gap.code}${gap.kind ? ` (${gap.kind})` : ''}${gap.id ? ` ${gap.id}` : ''}: ${gap.state}${gap.reason ? ` — ${gap.reason}` : ''}${gap.status ? ` (HTTP ${gap.status})` : ''}.`)),
    ...reviews.changes.map((change) => row(`Recheck: ${change.kind} ${change.id} ${change.change}; the first observation is retained without currentness.`)),
  ];
  return [
    { title: 'Review briefing', rows: attention },
    ...changeRows(footprint, sources, target),
    { title: 'Open and uncertain threads', rows: open.length
      ? open.map(threadRow)
      : [row(reviews.state === 'complete' && reviews.refresh === 'stable' && target.state === 'stable'
          ? 'No open threads observed in this collection.'
          : 'No open threads captured; remaining findings are unknown.')] },
    ...(issues.length ? [{ title: 'Review and CI concerns', rows: issues }] : []),
    { title: 'Review provenance', rows: otherReviews.length
      ? otherReviews.map(reviewRow)
      : [row(concerns.length ? 'All captured reviews are shown in the concerns above.' : 'No review records captured. This does not establish review coverage.')] },
    { title: 'Resolved threads', rows: resolved.length ? resolved.map(threadRow) : [row('None captured.')], fold: true },
  ];
}

export function renderReviewBriefing(evidence) {
  const item = ({ text, link }, indent) => `${indent}${text}${link ? ` — ${link}` : ''}`;
  return reviewBriefing(evidence).flatMap(({ title, rows }) => [title, ...rows.flatMap((entry) => [item(entry, '  '),
    ...(entry.details ?? []).filter((detail) => detail.terminal !== false).map((detail) => item(detail, '    ')),
    ...(entry.omitted ? [`    ${entry.omitted} path(s) omitted from terminal; listed in HTML/JSON.`] : []),
  ])]);
}
