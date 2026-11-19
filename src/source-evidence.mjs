import { createHash } from 'node:crypto';
import { isSha1, localGit } from './git.mjs';

export const maxSourceReferences = 8;
const maxBlobBytes = 1024 * 1024;

export function parseSourceLocator(input) {
  const match = /^(.+):([0-9]+)(?:-([0-9]+))?$/s.exec(input);
  return match?.[0] === input
    ? { path: match[1], startLine: Number(match[2]), endLine: Number(match[3] ?? match[2]) }
    : { path: input, startLine: null, endLine: null };
}

function validSourceLocator({ path, startLine, endLine }) {
  return typeof path === 'string' && Buffer.byteLength(path) <= 4096 && !path.includes('\\') && !path.includes('\0')
    && path.split('/').every((segment) => segment && segment !== '.' && segment !== '..')
    && Number.isSafeInteger(startLine) && startLine > 0 && Number.isSafeInteger(endLine) && endLine >= startLine;
}

export async function readSourceHead(root, { run } = {}) {
  const result = await localGit(root, run)(['--no-replace-objects', 'rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}']);
  const head = result.ok ? result.stdout.trim() : null;
  return isSha1(head) ? head : null;
}

// Callers establish regular-file tree membership before reading an object.
export async function readTextBlob(git, blob, limitBytes = maxBlobBytes) {
  const size = await git(['--no-replace-objects', 'cat-file', '-s', blob]);
  const bytes = Number(size.stdout);
  if (!size.ok || !/^\d+\n$/.test(size.stdout) || !Number.isSafeInteger(bytes)) {
    return { diagnostic: 'SOURCE_BLOB_UNAVAILABLE', resolution: 'unavailable' };
  }
  if (bytes > limitBytes) {
    return { diagnostic: 'SOURCE_BLOB_TOO_LARGE', validation: 'unsupported', blobSize: { bytes, limitBytes } };
  }
  const content = await git(['--no-replace-objects', 'cat-file', 'blob', blob], { rawOutput: true });
  if (!content.ok || content.stdout.length !== bytes) {
    return { diagnostic: 'SOURCE_BLOB_UNAVAILABLE', resolution: 'unavailable' };
  }
  if (createHash('sha1').update(`blob ${bytes}\0`).update(content.stdout).digest('hex') !== blob) {
    return { diagnostic: 'SOURCE_BLOB_MISMATCHED', resolution: 'unavailable', binding: 'mismatched' };
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(content.stdout);
  } catch {
    return { diagnostic: 'SOURCE_NOT_UTF8_TEXT', validation: 'unsupported' };
  }
  if (text.includes('\0')) {
    return { diagnostic: 'SOURCE_NOT_UTF8_TEXT', validation: 'unsupported' };
  }
  return { text };
}

export async function readSourceReferences(root, subject, locators, { run } = {}) {
  const git = localGit(root, run);
  const commit = subject.commit;
  const inputs = locators.map((locator) => {
    const { path = null, startLine = null, endLine = null } = locator ?? {};
    return { path, startLine, endLine };
  });
  const available = root && isSha1(commit) && inputs.some(validSourceLocator)
    ? await git(['--no-replace-objects', 'rev-parse', '--verify', '--end-of-options', `${commit}^{commit}`])
    : null;
  const commitMatches = available?.ok && available.stdout.trim() === commit;
  // At most eight explicit, independently bounded lookups. No working-tree
  // reads, text conversions, replacement refs, submodule traversal or fetch.
  return Promise.all(inputs.map(async ({ path, startLine, endLine }) => {
    const result = { type: 'source', reference: { subject, path, startLine, endLine }, observed: null,
      validation: 'valid', resolution: 'not-attempted', binding: 'unknown', freshness: 'unknown',
      execution: 'not-applicable', provenance: 'unverified', correspondence: 'unknown', diagnostic: null };
    const stop = (diagnostic, fields = {}) => ({ ...result, ...fields, diagnostic });
    if (!validSourceLocator({ path, startLine, endLine })) {
      return stop('SOURCE_REFERENCE_MALFORMED', { validation: 'malformed' });
    }
    if (!commitMatches) {
      return available?.ok
        ? stop('SOURCE_COMMIT_MISMATCHED', { resolution: 'unavailable', binding: 'mismatched' })
        : stop('SOURCE_COMMIT_UNAVAILABLE', { resolution: 'unavailable' });
    }
    const tree = await git(['--no-replace-objects', '--literal-pathspecs', 'ls-tree', '-z', '--full-tree', commit, '--', path]);
    if (!tree.ok) {
      return stop('SOURCE_TREE_UNAVAILABLE', { resolution: 'unavailable' });
    }
    if (!tree.stdout) {
      return stop('SOURCE_PATH_MISSING', { resolution: 'missing' });
    }
    const entry = /^(\d{6}) (blob|tree|commit) ([a-f0-9]{40})\t([^\0]+)\0$/.exec(tree.stdout);
    if (!entry || entry[4] !== path) {
      return stop('SOURCE_TREE_IDENTITY_UNKNOWN', { resolution: 'ambiguous' });
    }
    const [, mode, kind, blob] = entry;
    if (kind !== 'blob' || !['100644', '100755'].includes(mode)) {
      return stop('SOURCE_NOT_REGULAR_FILE', { validation: 'unsupported' });
    }
    const content = await readTextBlob(git, blob);
    if (content.diagnostic) {
      return { ...result, ...content };
    }
    const { text } = content;
    let lineCount = Number(text.length > 0 && !text.endsWith('\n'));
    for (let newline = text.indexOf('\n'); newline !== -1; newline = text.indexOf('\n', newline + 1)) {
      lineCount++;
    }
    const observed = { commit, path, blob, mode, lineCount };
    if (endLine > lineCount) {
      return stop('SOURCE_RANGE_MISSING', { observed, resolution: 'missing' });
    }
    return { ...result, observed, resolution: 'resolved', binding: 'matched', provenance: 'verified' };
  }));
}
