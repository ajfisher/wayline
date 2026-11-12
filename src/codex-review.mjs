import { isSha1 } from './git.mjs';

// Calibrated github.com provider profile; see the pinned examples in m1c-reviews.md.
const profile = { login: 'chatgpt-codex-connector[bot]', userId: 199175422, appId: 1144995 };
const summaryMarker = '<!-- codex-pull-request-review-summary -->';
const receiptMarker = '<!-- codex-review-receipt:v1 -->';
const text = (value) => typeof value === 'string' && value.length <= 128 ? value : null;
const numberId = (value) => Number.isSafeInteger(value) && value > 0 ? value : null;

export const timestamp = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value)
  && Number.isFinite(Date.parse(value))
  ? value
  : null;

function summaryState(body) {
  const lines = body.split(/\r?\n/);
  const states = lines.filter((line) => line.startsWith('<!-- codex-review-state:'));
  const match = states.length === 1 && states[0] === lines[1] && /^<!-- codex-review-state:v1 (\{.*\}) -->$/.exec(lines[1]);
  if (lines[0] !== summaryMarker || !match) {
    return null;
  }
  try {
    const payload = JSON.parse(match[1]);
    const code = payload.code_review;
    // The observed v1 envelope is compact JSON. Reject duplicate keys or
    // alternate encodings rather than deciding which state should win.
    if (JSON.stringify(payload) !== match[1] || !isSha1(code?.commit_sha)
      || typeof code.status !== 'string' || !/^[a-z_]{1,32}$/.test(code.status)
      || ![null, true, false].includes(code.has_any_findings) || ![null, true, false].includes(code.has_unresolved_findings)
      || (code.has_any_findings === false && code.has_unresolved_findings === true)) {
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

function receiptPrefix(body) {
  if ((body.match(/\*\*Reviewed commit:\*\*/g) ?? []).length !== 1) {
    return null;
  }
  const lines = body.split(/\r?\n/);
  if (lines[0] !== receiptMarker || lines[1] !== '' || lines[3] !== ''
    || !lines[2]?.startsWith('Codex Review: Didn\'t find any major issues.')) {
    return null;
  }
  return /^\*\*Reviewed commit:\*\* `([a-f0-9]{10,40})`$/.exec(lines[4] ?? '')?.[1] ?? null;
}

export function codexComment(row, repository, number) {
  const body = typeof row.body === 'string' ? row.body : '';
  const summary = body.startsWith('<!-- codex-pull-request-review-summary') || body.startsWith('<!-- codex-review-state:');
  if (!summary && !body.startsWith('<!-- codex-review-receipt:')) {
    return null;
  }
  const scoped = typeof row.issue_url === 'string' && row.issue_url.toLowerCase() === `https://api.github.com/repos/${repository}/issues/${number}`;
  const actor = { login: text(row.user?.login), id: numberId(row.user?.id), type: text(row.user?.type),
    appId: numberId(row.performed_via_github_app?.id) };
  const originVerified = scoped && actor.login === profile.login && actor.id === profile.userId
    && actor.type === 'Bot' && actor.appId === profile.appId;
  const createdAt = timestamp(row.created_at);
  const updatedAt = timestamp(row.updated_at);
  const prefix = summary ? null : receiptPrefix(body);
  const record = { id: String(row.id), mechanism: summary ? 'codex-summary' : 'codex-receipt', transport: 'github-issue-comment',
    link: scoped ? `https://github.com/${repository}/pull/${number}#issuecomment-${row.id}` : null,
    actor, originVerified, createdAt, updatedAt, edit: !createdAt || !updatedAt ? 'unknown' : createdAt === updatedAt ? 'unchanged' : 'edited',
    commit: null, reportedPrefix: prefix, completion: 'unknown', state: null, findingDisposition: 'unknown', provenance: 'unverified',
    provenanceScope: summary ? 'app-origin' : 'receipt',
    correspondence: 'unknown', hasFindings: null, hasUnresolvedFindings: null, corroboratedBy: null, formatVersion: null, diagnostic: null };
  const stop = (diagnostic) => ({ ...record, diagnostic });
  if (!originVerified) {
    return stop('CODEX_ORIGIN_UNVERIFIED');
  }
  if (!createdAt || !updatedAt || Date.parse(updatedAt) < Date.parse(createdAt)) {
    return stop('CODEX_TIMESTAMPS_UNAVAILABLE');
  }
  if (!summary) {
    if (record.edit !== 'unchanged') {
      return stop('CODEX_RECEIPT_EDITED');
    }
    if (!prefix) {
      return stop('CODEX_RECEIPT_FORMAT_UNSUPPORTED');
    }
    return { ...record, formatVersion: 1, commit: isSha1(prefix) ? prefix : null, completion: 'completed', provenance: 'verified', findingDisposition: 'no-major-issues-reported' };
  }
  const code = summaryState(body);
  if (!code) {
    return stop('CODEX_SUMMARY_FORMAT_UNSUPPORTED');
  }
  const completed = code.status === 'completed';
  const pending = ['running', 'pending', 'queued'].includes(code.status);
  const disposition = code.has_unresolved_findings === true ? 'unresolved-reported' : code.has_any_findings === true ? 'findings-reported' : 'unknown';
  return { ...record, formatVersion: 1, commit: code.commit_sha, state: code.status, provenance: 'verified', completion: completed ? 'completed' : pending ? 'pending' : 'unknown',
    hasFindings: code.has_any_findings, hasUnresolvedFindings: code.has_unresolved_findings,
    findingDisposition: completed && code.has_any_findings === false && code.has_unresolved_findings === false ? 'no-findings-reported' : disposition };
}

export function corroborateCodex(records, knownCommits) {
  const summaries = records.filter((row) => row.mechanism === 'codex-summary' && row.originVerified);
  const summary = summaries.length === 1 ? summaries[0] : null;
  if (summary?.findingDisposition !== 'no-findings-reported') {
    return records;
  }
  // No run ID is exposed. A unique same-commit receipt close to the managed
  // update corroborates the reported outcome, without identifying a run.
  const candidates = records.filter((row) => row.mechanism === 'codex-receipt' && row.provenance === 'verified'
    && summary.commit.startsWith(row.reportedPrefix) && Date.parse(summary.updatedAt) >= Date.parse(row.createdAt)
    && Date.parse(summary.updatedAt) - Date.parse(row.createdAt) <= 5000
    && !knownCommits.some((commit) => commit && commit !== summary.commit && commit.startsWith(row.reportedPrefix)));
  return records.map((row) => candidates.length === 1 && row === candidates[0]
    ? { ...row, commit: summary.commit, findingDisposition: 'reported-clean', corroboratedBy: summary.id }
    : row);
}
