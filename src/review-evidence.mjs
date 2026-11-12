import { createHash } from 'node:crypto';
import { isSha1 } from './git.mjs';
import { codexComment, corroborateCodex, timestamp } from './codex-review.mjs';
import { threadCommentLimit } from './github-review.mjs';

const absent = { state: 'unavailable', rows: [], reason: 'adapter-unavailable' };
const text = (value, max = 128) => typeof value === 'string' && value.length && value.length <= max ? value : null;
const oid = (value) => isSha1(value) ? value : null;
const databaseId = (value) => typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value) ? value : null;
const line = (value) => Number.isSafeInteger(value) && value > 0 ? value : null;
const bodyHash = (row) => typeof row.body === 'string' ? createHash('sha256').update(row.body).digest('hex') : null;
const byId = (a, b) => a.value.id < b.value.id ? -1 : Number(a.value.id !== b.value.id);

function actor(author, prAuthor) {
  const id = text(author?.id);
  return { id, login: text(author?.login), type: text(author?.__typename), relation: id && prAuthor
    ? id === prAuthor ? 'pr-author' : 'different-account'
    : 'unknown' };
}

function edit(row) {
  if (timestamp(row.lastEditedAt) || row.includesCreatedEdit === true) {
    return 'edited';
  }
  return row.lastEditedAt === null && row.includesCreatedEdit === false ? 'unchanged' : 'unknown';
}

function excerpt(body) {
  // Never render Markdown, images, embeds or hidden markup. Keep a bounded
  // plain-text cue; the original conversation is available through the ID.
  return typeof body === 'string'
    ? body.slice(0, 2048).replace(/<!--[^]*?(?:-->|$)/g, ' ').replace(/<[^>\r\n]*>/g, ' ')
        .replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g, '$1').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 220)
    : '';
}

function formal(row, pullLink, prAuthor) {
  const db = databaseId(row.fullDatabaseId);
  const identity = actor(row.author, prAuthor);
  const state = text(row.state);
  const submittedAt = timestamp(row.submittedAt);
  const completion = state === 'PENDING'
    ? 'pending'
    : state === 'DISMISSED'
      ? 'dismissed'
      : submittedAt && ['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED'].includes(state) ? 'completed' : 'unknown';
  return { value: { id: db ?? row.id, nodeId: row.id, mechanism: 'github-formal', transport: 'github-review',
    link: db ? `${pullLink}#pullrequestreview-${db}` : null, actor: identity, authorAssociation: text(row.authorAssociation),
    state, completion, submittedAt, lastEditedAt: timestamp(row.lastEditedAt), edit: edit(row), commit: oid(row.commit?.oid),
    findingDisposition: state === 'CHANGES_REQUESTED' ? 'changes-requested' : state === 'COMMENTED' ? 'commentary' : 'unknown',
    excerpt: completion === 'completed' ? excerpt(row.body) : '',
    provenance: identity.id && identity.login && identity.type ? 'verified' : 'unverified', correspondence: 'unknown' }, hash: bodyHash(row) };
}

function thread(row, pullLink, prAuthor) {
  const input = row.comments;
  const nodes = Array.isArray(input?.nodes) ? input.nodes.slice(0, threadCommentLimit) : [];
  const count = Number.isSafeInteger(input?.totalCount) && input.totalCount >= 0 ? input.totalCount : null;
  const ids = new Set();
  const numericIds = new Set();
  const comments = [];
  const hashes = [];
  for (const item of nodes) {
    const id = text(item?.id);
    const db = databaseId(item?.fullDatabaseId);
    if (!id || ids.has(id) || (db && numericIds.has(db))) {
      continue;
    }
    ids.add(id);
    if (db) {
      numericIds.add(db);
    }
    comments.push({ id: db ?? id, nodeId: id, link: db ? `${pullLink}#discussion_r${db}` : null,
      actor: actor(item.author, prAuthor), excerpt: excerpt(item.body), createdAt: timestamp(item.createdAt), updatedAt: timestamp(item.updatedAt),
      edit: edit(item), lastEditedAt: timestamp(item.lastEditedAt), originalCommit: oid(item.originalCommit?.oid), anchorCommit: oid(item.commit?.oid),
      reviewId: databaseId(item.pullRequestReview?.fullDatabaseId), reviewedCommit: oid(item.pullRequestReview?.commit?.oid),
      replyTo: item.replyTo === null ? null : text(item.replyTo?.id) ?? 'unknown' });
    hashes.push(bodyHash(item));
  }
  const roots = comments.filter((comment) => comment.replyTo === null);
  const root = roots.length === 1 ? roots[0] : null;
  const state = row.isResolved === true ? 'resolved' : row.isResolved === false ? 'open' : 'unknown';
  const commentsComplete = Boolean(root) && Array.isArray(input?.nodes) && input.pageInfo?.hasNextPage === false
    && nodes.length === input.nodes.length && count === comments.length;
  return { value: { id: row.id, link: root?.link ?? comments[0]?.link ?? null, state,
    outdated: typeof row.isOutdated === 'boolean' ? row.isOutdated : null, resolvedBy: text(row.resolvedBy?.login),
    path: text(row.path, 4096), line: line(row.line), originalLine: line(row.originalLine), diffSide: text(row.diffSide),
    reviewedCommit: root?.reviewedCommit ?? null, rootCommentId: root?.id ?? null, commentsComplete, commentCount: count, comments,
    disposition: 'unknown', remediation: 'unverified' }, hashes };
}

export function unavailableReviews(state, reason, status = null) {
  return { state, refresh: 'not-attempted', observations: [], threads: [], changes: [], diagnostics: [{ code: 'REVIEW_COLLECTION_UNAVAILABLE', state, reason, status }] };
}

function changesBetween(first, second) {
  const changes = [];
  for (const kind of Object.keys(first)) {
    const key = ({ value }) => value.nodeId ?? value.id;
    const before = new Map(first[kind].map((item) => [key(item), item]));
    const after = new Map(second[kind].map((item) => [key(item), item]));
    for (const identifier of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(identifier);
      const next = after.get(identifier);
      if (JSON.stringify(old) === JSON.stringify(next)) {
        continue;
      }
      const change = !next
        ? 'disappeared'
        : !old
            ? 'appeared'
            : next.value.state === 'DISMISSED' && old.value.state !== 'DISMISSED'
              ? 'dismissed'
              : old.hash !== next.hash ? 'body-changed' : 'changed';
      changes.push({ kind, id: (old ?? next).value.id, change });
    }
  }
  return changes;
}

export async function collectReviews(github, subject, pr) {
  const { repository } = subject;
  const pullLink = `https://github.com/${repository}/pull/${pr.number}`;
  async function snapshot() {
    const [formalResult, commentResult, threadResult] = await Promise.all([
      github.formalReviews?.(repository, pr) ?? absent,
      github.reviewComments?.(repository, pr.number) ?? absent,
      github.reviewThreads?.(repository, pr) ?? absent,
    ]);
    const diagnostics = [];
    for (const [kind, result] of [['formal', formalResult], ['issue-comments', commentResult], ['threads', threadResult]]) {
      if (result.state !== 'complete') {
        diagnostics.push({ code: 'REVIEW_COLLECTION_GAP', kind, state: result.state, reason: result.reason, status: result.status ?? null });
      }
    }
    const authors = [formalResult.context, threadResult.context];
    const prAuthor = authors.every((entry) => entry?.author?.id && entry.author.id === authors[0]?.author?.id) ? authors[0].author.id : null;
    if (!diagnostics.length && authors.some((entry) => entry?.commentCount !== commentResult.rows.length)) {
      diagnostics.push({ code: 'REVIEW_COMMENT_COUNT_UNVERIFIED', kind: 'issue-comments', state: 'incomplete' });
    }
    const managed = [];
    for (const row of commentResult.rows) {
      const value = codexComment(row, repository, pr.number);
      if (value) {
        managed.push({ value, hash: bodyHash(row) });
      }
    }
    const formals = formalResult.rows.map((row) => formal(row, pullLink, prAuthor)).sort(byId);
    const reviewCommits = new Map(formals.map(({ value }) => [value.id, value.commit]));
    const threads = threadResult.rows.map((row) => thread(row, pullLink, prAuthor));
    for (const { value } of threads) {
      if (!value.commentsComplete || value.state === 'unknown' || value.outdated === null) {
        diagnostics.push({ code: 'REVIEW_THREAD_DETAILS_INCOMPLETE', kind: 'threads', id: value.id, state: 'incomplete' });
      }
      if (value.comments.some((comment) => comment.reviewedCommit && reviewCommits.get(comment.reviewId)
        && reviewCommits.get(comment.reviewId) !== comment.reviewedCommit)) {
        diagnostics.push({ code: 'REVIEW_THREAD_COMMIT_MISMATCHED', kind: 'threads', id: value.id, state: 'incomplete' });
      }
    }
    const collections = [formalResult, commentResult, threadResult];
    const state = !diagnostics.length
      ? 'complete'
      : collections.every((item) => !item.rows.length && item.state !== 'complete')
        ? collections.every((item) => item.state === 'denied') ? 'denied' : 'unavailable'
        : 'incomplete';
    return { state, diagnostics, records: { formal: formals,
      managed: managed.sort(byId), threads: threads.sort(byId) } };
  }

  const first = await snapshot();
  const second = first.state === 'complete' ? await snapshot() : null;
  const changes = second?.state === 'complete' ? changesBetween(first.records, second.records) : [];
  const refresh = !second ? 'not-attempted' : second.state !== 'complete' ? 'unavailable' : changes.length ? 'changed' : 'stable';
  const state = refresh === 'changed' || refresh === 'unavailable' ? 'incomplete' : first.state;
  const diagnostics = [...first.diagnostics, ...(second?.diagnostics ?? []).map((item) => ({ ...item, phase: 'recheck' }))];
  const formals = first.records.formal.map((item) => item.value);
  const managed = first.records.managed.map((item) => item.value);
  const known = [subject.commit, pr.head, ...formals.map((row) => row.commit)];
  return { state, refresh, changes, diagnostics, observations: [...formals, ...(refresh === 'stable' ? corroborateCodex(managed, known) : managed)],
    threads: first.records.threads.map((item) => item.value) };
}

export function finaliseReviews(reviews, subject, target) {
  const stable = reviews.refresh === 'stable' && reviews.state === 'complete' && target.state === 'stable';
  const head = ['stable', 'changed'].includes(target.state) ? target.current?.head : null;
  function freshness(commit, prefix, eligible) {
    if (head && (commit ? head !== commit : prefix && !head.startsWith(prefix))) {
      return 'stale';
    }
    return stable && commit && eligible ? 'current' : 'unknown';
  }
  const subjectRelation = (commit) => !commit || !subject.commit ? 'unknown' : commit === subject.commit ? 'selected' : 'other';
  return { ...reviews,
    observations: reviews.observations.map((row) => ({ ...row, subjectRelation: subjectRelation(row.commit), freshness: freshness(row.commit,
      row.provenance === 'verified' ? row.reportedPrefix : null, row.provenance === 'verified' && (row.mechanism === 'github-formal'
        ? row.completion === 'completed' && row.edit === 'unchanged'
        : row.mechanism === 'codex-summary' || Boolean(row.corroboratedBy))) })),
    threads: reviews.threads.map((row) => ({ ...row, subjectRelation: subjectRelation(row.reviewedCommit),
      freshness: freshness(row.reviewedCommit, null, row.commentsComplete && row.comments.find((comment) => comment.id === row.rootCommentId)?.edit === 'unchanged') })),
  };
}
