import { isSha1, localGit } from './git.mjs';
import { rolesFor } from './files.mjs';
import { diffCommitted, measureChangeLines, unmeasuredPath } from './change-lines.mjs';
import { categoryFor, changeCategories } from './change-purpose.mjs';

const maxPaths = 400;
const comparison = 'local-merge-base-to-head';
const renames = 'add-delete';

export function parseRawPaths(output) {
  const entries = [];
  const seen = new Set();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let pathCount = 0;
  let unsupportedPathCount = 0;
  let unsafePathspec = false;
  let start = 0;
  while (start < output.length) {
    const headerEnd = output.indexOf(0, start);
    const end = headerEnd === -1 ? -1 : output.indexOf(0, headerEnd + 1);
    const header = end > headerEnd + 1
      ? /^:(\d{6}) (\d{6}) ([a-f0-9]{40}) ([a-f0-9]{40}) ([ADMTUXB])$/.exec(output.toString('latin1', start, headerEnd))
      : null;
    if (!header) {
      return null;
    }
    const [, oldMode, newMode, oldOid, newOid, status] = header;
    const pathBytes = output.subarray(headerEnd + 1, end);
    const identity = pathBytes.toString('latin1');
    if (seen.has(identity)) {
      return null;
    }
    seen.add(identity);
    pathCount++;
    start = end + 1;
    try {
      const path = decoder.decode(pathBytes);
      unsafePathspec ||= path.split('/').some((part) => !part || part === '.' || part === '..');
      if (entries.length < maxPaths) {
        entries.push({ status, path, before: { mode: oldMode, oid: oldOid }, after: { mode: newMode, oid: newOid } });
      }
    } catch {
      unsupportedPathCount++;
    }
  }
  return { entries, pathCount, unsupportedPathCount, unsafePathspec };
}

export async function readReviewFootprint(root, subject, pr, { run, reportedPathCount = null } = {}) {
  const base = pr?.base ?? null;
  const head = subject.commit;
  const counts = { reportedPathCount, unsupportedPathCount: null };
  const unavailable = (reason, mergeBase = null, state = 'unavailable') => ({ state, reason, base, head, mergeBase,
    comparison, renames, pathCount: null, paths: [], ...counts, gaps: [reason] });
  if (!root || !pr || !isSha1(base) || !isSha1(head)) {
    return unavailable('comparison-not-available');
  }
  if (head !== pr.head) {
    return unavailable('historical-base-not-established');
  }
  const git = localGit(root, run, { committedComparison: true });
  const ancestor = await git(['--no-replace-objects', 'merge-base', '--all', base, head], { rejectStderr: true });
  const mergeBase = ancestor.ok ? ancestor.stdout.trim() : null;
  if (!isSha1(mergeBase)) {
    return unavailable('unique-local-merge-base-not-available');
  }
  const diff = await diffCommitted(git, ['--raw', '--no-abbrev'], mergeBase, head);
  if (!diff.ok) {
    return diff.limit
      ? unavailable(`path-comparison-${diff.limit}`, mergeBase, 'incomplete')
      : unavailable('local-path-comparison-not-available', mergeBase);
  }
  const inventory = parseRawPaths(diff.stdout);
  if (!inventory) {
    return unavailable('path-comparison-invalid', mergeBase, 'incomplete');
  }
  const { entries, pathCount, unsupportedPathCount, unsafePathspec } = inventory;
  const gaps = [
    ...(pathCount - unsupportedPathCount > maxPaths ? ['path-limit'] : []),
    ...(unsupportedPathCount ? ['path-encoding-unsupported'] : []),
    ...(reportedPathCount !== null && reportedPathCount !== pathCount ? ['pr-path-count-mismatch'] : []),
  ];
  // A directory pathspec can also select an uncaptured descendant. Only
  // measure when every path is present and can round-trip through argv.
  const measurements = entries.length === pathCount && !unsafePathspec
    ? await measureChangeLines(git, entries, mergeBase, head)
    : new Map();
  const paths = entries.map((entry) => {
    const { path, status } = entry;
    return { status, path, roles: rolesFor(path), category: categoryFor(path),
      lines: measurements.get(path) ?? unmeasuredPath(entry, unsafePathspec ? 'pathspec-unsupported' : 'path-inventory-incomplete') };
  });
  return { state: gaps.length ? 'incomplete' : 'complete', reason: gaps[0] ?? null, base, head, mergeBase,
    comparison, renames, pathCount, paths, reportedPathCount, unsupportedPathCount, gaps };
}

const emptyTotals = () => ({ files: 0, measuredFiles: 0, additions: 0, deletions: 0, linkedFiles: 0,
  sourceLinkedFiles: 0, checkLinkedFiles: 0, reviewLinkedFiles: 0 });

function countFile(values, file) {
  const { lines, sourceRanges, checkRunIds, threadIds } = file;
  const source = Number(sourceRanges.length > 0);
  const checks = Number(checkRunIds.length > 0);
  const review = Number(threadIds.length > 0);
  values.files++;
  values.measuredFiles += Number(lines.reason === null);
  values.additions += lines.additions ?? 0;
  values.deletions += lines.deletions ?? 0;
  values.linkedFiles += Number(Boolean(source || checks || review));
  values.sourceLinkedFiles += source;
  values.checkLinkedFiles += checks;
  values.reviewLinkedFiles += review;
}

export function groupReviewPaths({ paths, ...scope }, sources, threads, checks) {
  const areas = new Map();
  const linked = new Set();
  const totals = emptyTotals();
  const categories = new Map();
  for (const file of paths) {
    const slash = file.path.indexOf('/');
    const area = slash < 0 ? 'Repository root' : file.path.slice(0, slash + 1);
    const files = areas.get(area) ?? [];
    const threadIds = threads.filter((thread) => thread.path === file.path).map((thread) => thread.id);
    threadIds.forEach((id) => linked.add(id));
    const sourceRanges = sources.filter((source) => source.binding === 'matched' && source.reference.path === file.path
      && source.reference.subject.commit === scope.head).map(({ reference }) => [reference.startLine, reference.endLine]);
    const checkRunIds = checks.filter((check) => check.binding === 'matched' && check.reference.workflowPath === file.path
      && check.reference.subject.commit === scope.head).map(({ reference }) => reference.checkRunId);
    const entry = { ...file, sourceRanges, threadIds, checkRunIds };
    files.push(entry);
    areas.set(area, files);
    const category = categories.get(file.category) ?? emptyTotals();
    countFile(totals, entry);
    countFile(category, entry);
    categories.set(file.category, category);
  }
  const summarise = (values, empty = false) => ({ ...values, unknownLineFiles: values.files - values.measuredFiles,
    additions: values.measuredFiles || empty ? values.additions : null,
    deletions: values.measuredFiles || empty ? values.deletions : null, unlinkedFiles: values.files - values.linkedFiles });
  return { ...scope, areas: Array.from(areas, ([area, files]) => ({ area, files })),
    unlinkedThreadIds: threads.filter((thread) => !linked.has(thread.id)).map((thread) => thread.id),
    totals: summarise(totals, scope.state === 'complete' && scope.pathCount === 0),
    categories: changeCategories.filter(({ id }) => categories.has(id)).map(({ id }) => ({ id, ...summarise(categories.get(id)) })) };
}
