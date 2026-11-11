import { isSha1 } from './git.mjs';
import { maxSourceReferences, readSourceHead, readSourceReferences } from './source-evidence.mjs';

export function subjectFreshness(observation, target) {
  if (observation.binding !== 'matched' || observation.resolution !== 'resolved' || !target.current?.head) {
    return 'unknown';
  }
  if (observation.reference.subject.commit !== target.current.head) {
    return 'stale';
  }
  return target.state === 'stable' ? 'current' : 'unknown';
}

export async function observeEvidence(repository, request, { readSources = readSourceReferences, readHead = readSourceHead } = {}) {
  const locators = request.sources ?? [];
  if (!Array.isArray(locators) || locators.length > maxSourceReferences) {
    throw new Error('Source reference limit exceeded.');
  }
  const initialHead = isSha1(repository?.head) ? repository.head : null;
  const commit = request.commit ?? initialHead;
  const subject = { repository: repository?.githubRepository ?? null, commit: isSha1(commit) ? commit : null };
  const root = repository?.root ?? null;
  const sources = await readSources(root, subject, locators);
  const currentHead = root ? await readHead(root) : null;
  const target = { kind: 'local-head', initial: initialHead ? { head: initialHead } : null, current: currentHead ? { head: currentHead } : null,
    state: !initialHead || !currentHead ? 'unavailable' : initialHead === currentHead ? 'stable' : 'changed' };
  return { version: 1, subject, target, sources: sources.map((source) => ({ ...source, freshness: subjectFreshness(source, target) })) };
}

export function renderEvidence(evidence) {
  const { subject, target, sources } = evidence;
  const sourceLines = sources.map(({ reference, observed, ...result }) =>
    `  ${reference.path}:${reference.startLine ?? '?'}-${reference.endLine ?? '?'} | ${result.validation}/${result.resolution}/${result.binding}/${result.freshness} | provenance ${result.provenance}`
    + (observed ? ` | blob ${observed.blob}, ${observed.lineCount} lines` : '') + (result.diagnostic ? ` | ${result.diagnostic}` : ''));
  return [
    `Evidence (read-only): ${subject.repository ?? 'local repository'} @ ${subject.commit ?? 'unknown'}`,
    `Comparison: ${target.kind} ${target.state} | initial ${target.initial?.head ?? 'unknown'} | rechecked ${target.current?.head ?? 'unknown'}`,
    'Source references (committed blobs):',
    ...(sourceLines.length ? sourceLines : ['  None requested.']),
    'Source provenance describes local Git object verification; publication to GitHub is unverified.',
    'Source has no execution outcome. Behavioural correspondence is unknown; no gate or acceptance assessed.',
  ];
}
