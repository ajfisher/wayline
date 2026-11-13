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
  return `CI checks observed: ${observations.length} (${outcomes.join(', ')}).`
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

export function reviewBriefing({ subject, target, reviews, checks }) {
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
  const footprintRows = [row(footprint.mergeBase
    ? `${footprint.state} local comparison: ${footprint.pathCount} path(s), observed base ${footprint.base}; merge base ${footprint.mergeBase} → ${footprint.head}${footprint.reason ? ` (${footprint.reason})` : ''}.`
    : `Changed areas unavailable: ${footprint.reason}.`),
  row('Path matches are navigation cues. Significance, behavioural correspondence and remediation are unassessed.')];
  let terminalPathsRemaining = terminalPathLimit;
  for (const { area, files } of footprint.areas) {
    const counts = ['A', 'M', 'D'].map((status) => `${status}:${files.filter((file) => file.status === status).length}`).join(' ');
    const other = files.filter((file) => !['A', 'M', 'D'].includes(file.status)).length;
    const details = files.map((file) => row(`${file.status} ${file.path}${file.roles.length ? ` [${file.roles.join(', ')}]` : ''}`
      + (file.threadIds.length ? ` · same path threads ${file.threadIds.join(', ')}` : '')
      + (file.sourceRanges.length ? ` · source lines ${file.sourceRanges.map(([start, end]) => `${start}–${end}`).join(', ')}` : '')
      + (file.checkRunIds.length ? ` · workflow checks ${file.checkRunIds.join(', ')}` : '')));
    const shown = Math.min(details.length, terminalPathsRemaining);
    const omitted = details.length - shown;
    terminalPathsRemaining -= shown;
    footprintRows.push({ ...row(`${area} — ${files.length} captured path(s) (${counts}${other ? ` other:${other}` : ''})`), details, detailLabel: 'Changed paths', omitted });
  }
  if (footprint.unlinkedThreadIds.length) {
    footprintRows.push(row(`${footprint.unlinkedThreadIds.length} thread(s) have no captured path match; see their thread entries.`));
  }
  return [
    { title: 'Review briefing', rows: attention },
    { title: 'Open and uncertain threads', rows: open.length
      ? open.map(threadRow)
      : [row(reviews.state === 'complete' && reviews.refresh === 'stable' && target.state === 'stable'
          ? 'No open threads observed in this collection.'
          : 'No open threads captured; remaining findings are unknown.')] },
    ...(issues.length ? [{ title: 'Review and CI concerns', rows: issues }] : []),
    { title: 'Changed areas', rows: footprintRows },
    { title: 'Review provenance', rows: otherReviews.length
      ? otherReviews.map(reviewRow)
      : [row(concerns.length ? 'All captured reviews are shown in the concerns above.' : 'No review records captured. This does not establish review coverage.')] },
    { title: 'Resolved threads', rows: resolved.length ? resolved.map(threadRow) : [row('None captured.')], fold: true },
  ];
}

export function renderReviewBriefing(evidence) {
  const item = ({ text, link }, indent) => `${indent}${text}${link ? ` — ${link}` : ''}`;
  return reviewBriefing(evidence).flatMap(({ title, rows }) => [title, ...rows.flatMap((entry) => [item(entry, '  '),
    ...(entry.details ?? []).slice(0, entry.omitted ? -entry.omitted : undefined).map((detail) => item(detail, '    ')),
    ...(entry.omitted ? [`    ${entry.omitted} path(s) omitted from terminal; listed in HTML/JSON.`] : []),
  ])]);
}
