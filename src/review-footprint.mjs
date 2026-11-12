import { isSha1, localGit } from './git.mjs';
import { rolesFor } from './files.mjs';

const maxPaths = 400;

export async function readReviewFootprint(root, subject, pr) {
  const base = pr?.base ?? null;
  const head = subject.commit;
  const unavailable = (reason) => ({ state: 'unavailable', reason, base, head, mergeBase: null, pathCount: null, paths: [] });
  if (!root || !pr || !isSha1(base) || !isSha1(head)) {
    return unavailable('comparison-not-available');
  }
  if (head !== pr.head) {
    return unavailable('historical-base-not-established');
  }
  const git = localGit(root);
  const ancestor = await git(['--no-replace-objects', 'merge-base', '--all', base, head]);
  const mergeBase = ancestor.ok ? ancestor.stdout.trim() : null;
  if (!isSha1(mergeBase)) {
    return unavailable('unique-local-merge-base-not-available');
  }
  const diff = await git(['--no-replace-objects', 'diff', '--name-status', '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
    '--ignore-submodules=none', '-O/dev/null', mergeBase, head, '--'], { rawOutput: true });
  if (!diff.ok) {
    return unavailable('local-path-comparison-not-available');
  }
  let names;
  try {
    names = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(diff.stdout);
  } catch {
    return unavailable('path-encoding-unsupported');
  }
  const entries = names.split('\0');
  if (entries.pop() !== '' || entries.length % 2) {
    return unavailable('path-comparison-incomplete');
  }
  const paths = [];
  const seen = new Set();
  for (let i = 0; i < entries.length; i += 2) {
    const [status, path] = [entries[i], entries[i + 1]];
    if (!/^[ADMTUXB]$/.test(status) || !path || seen.has(path)) {
      return unavailable('path-comparison-invalid');
    }
    seen.add(path);
    if (paths.length < maxPaths) {
      paths.push({ status, path, roles: rolesFor(path) });
    }
  }
  return { state: seen.size > maxPaths ? 'incomplete' : 'complete', reason: seen.size > maxPaths ? 'path-limit' : null,
    base, head, mergeBase, pathCount: seen.size, paths };
}

export function groupReviewPaths({ paths, ...scope }, sources, threads, checks) {
  const areas = new Map();
  const linked = new Set();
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
    files.push({ ...file, sourceRanges, threadIds, checkRunIds });
    areas.set(area, files);
  }
  return { ...scope, areas: Array.from(areas, ([area, files]) => ({ area, files })),
    unlinkedThreadIds: threads.filter((thread) => !linked.has(thread.id)).map((thread) => thread.id) };
}
