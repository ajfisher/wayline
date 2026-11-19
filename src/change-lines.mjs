import { lstat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

const maxBlobBytes = 2 * 1024 * 1024;
const maxComparisonBytes = 32 * 1024 * 1024;
const maxPathspecBytes = 32 * 1024;
// Git's canonical empty SHA-1 tree. Use its attribute view so a checkout
// or committed attribute rule cannot reinterpret the measured blob pair.
const emptyTree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

export function diffCommitted(git, format, mergeBase, head, paths = []) {
  // No conversions, rename scans, submodule traversal or repository-defined
  // diff commands. The two-tree invocation reads the committed objects.
  return git(['--no-replace-objects', '--literal-pathspecs', '-c', 'diff.autoRefreshIndex=false', '-c', 'core.precomposeUnicode=false',
    'diff', ...format, '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
    '--ignore-submodules=none', '--submodule=short', '--no-relative', '--no-color', '-O/dev/null',
    mergeBase, head, '--', ...paths], { rawOutput: true, rejectStderr: true });
}

const unknownLines = (reason) => ({ additions: null, deletions: null, reason });
const regular = ({ mode }) => mode === '100644' || mode === '100755';

function unsupportedMode({ before, after }) {
  const modes = [before.mode, after.mode];
  if (modes.includes('160000')) {
    return 'submodule';
  }
  if (modes.includes('120000')) {
    return 'symlink';
  }
  return [before, after].some((side) => side.mode !== '000000' && !regular(side)) ? 'unsupported-file-mode' : null;
}

export const unmeasuredPath = (entry, reason) => unknownLines(unsupportedMode(entry) ?? reason);

async function blobSizes(git, entries) {
  const ids = new Set(entries.flatMap(({ before, after }) => [before, after].filter(regular).map(({ oid }) => oid)));
  const sizes = new Map();
  if (ids.size) {
    const result = await git(['--no-replace-objects', 'cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'],
      { input: [...ids].join('\n') + '\n', rejectStderr: true });
    if (result.ok) {
      for (const line of result.stdout.split('\n')) {
        const match = /^([a-f0-9]{40}) blob (\d+)$/.exec(line);
        if (match && ids.has(match[1]) && Number.isSafeInteger(Number(match[2]))) {
          sizes.set(match[1], Number(match[2]));
        }
      }
    }
  }
  return sizes;
}

function selectPaths(entries, sizes, lines) {
  const selected = [];
  let bytes = 0;
  const excludedAncestors = new Set();
  for (const entry of entries) {
    const { path, before, after } = entry;
    const blobBytes = [before, after].filter(regular).map(({ oid }) => sizes.get(oid));
    const cost = blobBytes.reduce((sum, size) => sum + size, 0);
    const reason = unsupportedMode(entry) ?? (blobBytes.includes(undefined)
      ? 'blob-size-unavailable'
      : blobBytes.some((size) => size > maxBlobBytes)
        ? 'blob-size-limit'
        : bytes + cost > maxComparisonBytes ? 'comparison-byte-limit' : null);
    if (reason) {
      lines.set(path, unknownLines(reason));
      // A literal pathspec still matches descendants. A deleted file named
      // "item" cannot select itself without also selecting "item/large" in head.
      for (let slash = path.indexOf('/'); slash !== -1; slash = path.indexOf('/', slash + 1)) {
        excludedAncestors.add(path.slice(0, slash));
      }
    } else {
      bytes += cost;
      selected.push(path);
    }
  }
  return selected.filter((path) => {
    if (excludedAncestors.has(path)) {
      lines.set(path, unknownLines('pathspec-overlap'));
      return false;
    }
    return true;
  });
}

function parseNumstat(output, paths) {
  const remaining = new Set(paths);
  const entries = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(output).split('\0');
  const lines = new Map();
  if (entries.pop() !== '') {
    return null;
  }
  for (const entry of entries) {
    const match = /^(\d+|-)\t(\d+|-)\t(.+)$/s.exec(entry);
    if (!match || !remaining.delete(match[3])) {
      return null;
    }
    const [, added, removed, path] = match;
    const additions = Number(added);
    const deletions = Number(removed);
    if (added === '-' && removed === '-') {
      lines.set(path, unknownLines('git-binary'));
    } else if (Number.isSafeInteger(additions) && Number.isSafeInteger(deletions)) {
      lines.set(path, { additions, deletions, reason: null });
    } else {
      return null;
    }
  }
  return remaining.size ? null : lines;
}

async function attributeGap(path) {
  if (!path) {
    return 'local-attributes-unavailable';
  }
  try {
    await lstat(path);
    return 'local-attributes-present';
  } catch (error) {
    return error.code === 'ENOENT' ? null : 'local-attributes-unavailable';
  }
}

async function readNumstat(git, paths, pathspec, mergeBase, head) {
  // info/attributes overrides even an explicit tree. Decline to measure
  // when that local input is present. Check again after reading Git's stats.
  const location = await git(['rev-parse', '--path-format=absolute', '--git-path', 'info/attributes'], { rawOutput: true, rejectStderr: true });
  const attributes = location.stdout.subarray(0, -1);
  const path = location.ok && location.stdout.at(-1) === 10 && isAbsolute(attributes.toString('utf8')) ? attributes : null;
  const before = await attributeGap(path);
  if (before) {
    return { reason: before };
  }
  const statsGit = (args, options) => git([`--attr-source=${emptyTree}`, '-c', 'core.bare=true', '-c', 'core.attributesFile=/dev/null',
    '-c', 'diff.default.binary=auto', '-c', 'diff.default.algorithm=myers',
    '-c', `core.bigFileThreshold=${maxBlobBytes}`, ...args], options);
  const result = await diffCommitted(statsGit, ['--numstat', '--diff-algorithm=myers', '--no-indent-heuristic'], mergeBase, head, pathspec);
  const after = await attributeGap(path);
  if (after) {
    return { reason: after };
  }
  if (!result.ok) {
    return { reason: result.limit ? `line-comparison-${result.limit}` : 'line-comparison-unavailable' };
  }
  try {
    const lines = parseNumstat(result.stdout, paths);
    if (lines) {
      return { lines };
    }
  } catch { /* A path that cannot round-trip as UTF-8 cannot join the inventory. */ }
  return { reason: 'line-comparison-incomplete' };
}

export async function measureChangeLines(git, entries, mergeBase, head) {
  const lines = new Map();
  const sizes = await blobSizes(git, entries.filter((entry) => !unsupportedMode(entry)));
  const paths = selectPaths(entries, sizes, lines);
  if (!paths.length) {
    return lines;
  }
  const pathspec = paths.length === entries.length ? [] : paths;
  let reason = 'measurement-pathspec-limit';
  if (pathspec.reduce((sum, path) => sum + Buffer.byteLength(path) + 1, 0) <= maxPathspecBytes) {
    const stats = await readNumstat(git, paths, pathspec, mergeBase, head);
    if (stats.lines) {
      return new Map([...lines, ...stats.lines]);
    }
    reason = stats.reason;
  }
  for (const path of paths) {
    lines.set(path, unknownLines(reason));
  }
  return lines;
}
