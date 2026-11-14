import { isSha1, localGit } from '../git.mjs';
import { maxSourceReferences, readSourceReferences } from '../source-evidence.mjs';

export const validPath = (path) => typeof path === 'string' && Buffer.byteLength(path) <= 4096
  && !path.includes('\\') && !path.includes('\0') && path.split('/').every((part) => part && part !== '.' && part !== '..');

export async function readChangedPaths(root, base, head) {
  const git = localGit(root);
  for (const commit of [base, head]) {
    if (!isSha1(commit)) {
      throw new Error('Expected full base and head commit IDs.');
    }
    const result = await git(['--no-replace-objects', 'rev-parse', '--verify', '--end-of-options', `${commit}^{commit}`]);
    if (!result.ok || result.stdout.trim() !== commit) {
      throw new Error(`Frozen commit unavailable in local Git: ${commit}`);
    }
  }
  const diff = await git(['--no-replace-objects', 'diff-tree', '-r', '--no-commit-id', '--name-only', '-z', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--no-relative', '--ignore-submodules=none', '-O/dev/null', base, head, '--'], { rawOutput: true });
  if (!diff.ok) {
    throw new Error('Frozen path inventory could not be replayed in local Git.');
  }
  const paths = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(diff.stdout).split('\0');
  if (paths.pop() !== '' || !paths.every(validPath) || new Set(paths).size !== paths.length) {
    throw new Error('Frozen path inventory is incomplete or unsupported.');
  }
  return paths.sort();
}

// Keep malformed candidate locators reportable without interpreting them as URLs or shell arguments.
export function sourceRange(value) {
  const fields = ['commit', 'path', 'startLine', 'endLine'];
  return {
    commit: typeof value?.commit === 'string' ? value.commit : null,
    path: typeof value?.path === 'string' ? value.path : null,
    startLine: Number.isSafeInteger(value?.startLine) ? value.startLine : null,
    endLine: Number.isSafeInteger(value?.endLine) ? value.endLine : null,
    ...(value && Object.keys(value).some((field) => !fields.includes(field)) ? { malformed: true } : {}),
  };
}

export const validRange = ({ commit, path, startLine, endLine, malformed }) => !malformed && isSha1(commit) && validPath(path)
  && Number.isSafeInteger(startLine) && startLine > 0 && Number.isSafeInteger(endLine) && endLine >= startLine;

const sourceKey = ({ commit, path, startLine, endLine, malformed }) => JSON.stringify([commit, path, startLine, endLine, malformed]);

export async function resolveRanges(root, scope, ranges) {
  const resolved = new Map();
  const lookups = [...new Map(ranges.map((range) => [sourceKey(range), range])).values()];
  if (lookups.length > 80) {
    throw new Error('Evaluation supports at most 80 distinct source references across both inputs.');
  }
  for (const range of lookups) {
    if (!validRange(range)) {
      resolved.set(sourceKey(range), { state: 'unsupported', diagnostic: 'malformed-source-reference' });
    } else if (range.commit !== scope.base && range.commit !== scope.head) {
      resolved.set(sourceKey(range), { state: 'unsupported', diagnostic: 'source-outside-comparison' });
    }
  }
  for (const commit of new Set([scope.base, scope.head])) {
    const pending = lookups.filter((range) => range.commit === commit && !resolved.has(sourceKey(range)));
    for (let i = 0; i < pending.length; i += maxSourceReferences) {
      const batch = pending.slice(i, i + maxSourceReferences);
      const observed = await readSourceReferences(root, { repository: scope.repository, commit }, batch);
      for (const [index, result] of observed.entries()) {
        const { resolution, binding, provenance, diagnostic } = result;
        const verified = resolution === 'resolved' && binding === 'matched' && provenance === 'verified';
        const unavailable = binding !== 'mismatched' && ['unavailable', 'ambiguous'].includes(resolution);
        resolved.set(sourceKey(batch[index]), verified
          ? { state: 'verified', blob: result.observed.blob }
          : { state: unavailable ? 'unavailable' : 'unsupported', diagnostic });
      }
    }
  }
  return (range) => ({ ...range, ...resolved.get(sourceKey(range)) });
}
