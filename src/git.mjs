import { runReadCommand } from './process.mjs';

export function localGit(directory, run = runReadCommand, { committedComparison = false } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_OPTIONAL_LOCKS = '0';
  // Missing promisor objects must stay unavailable, including on Git versions
  // that don't honour GIT_NO_LAZY_FETCH. Never invoke a transport from a read.
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_ALLOW_PROTOCOL = '';
  if (committedComparison) {
    env.GIT_ATTR_NOSYSTEM = '1';
    env.GIT_GRAFT_FILE = '/dev/null';
  }
  const config = committedComparison ? ['-c', 'advice.graftFileDeprecated=false'] : [];
  return (args, options) => run('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...config, ...args], { ...options, cwd: directory, env });
}

export const isSha1 = (value) => typeof value === 'string' && value.length === 40 && /^[a-f0-9]{40}$/.test(value);

export async function inspectConfigurationOwnership(root, { head, run } = {}) {
  const git = localGit(root, run);
  const index = await git(['ls-files', '--stage', '-z', '--', ':(icase).wayline']);
  // ls-tree does not support icase pathspecs. Enumerate only root names, then
  // recurse into exact case-equivalent roots. Never fall back to a full tree.
  const roots = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head ?? '')
    ? await git(['ls-tree', '-z', '--name-only', '--full-tree', head])
    : { ok: false, stdout: '' };
  const names = roots.stdout.split('\0').filter(Boolean);
  const rootsKnown = roots.ok && (!roots.stdout || roots.stdout.endsWith('\0')) && names.every((name) => !name.includes('/'));
  const aliases = names.filter((name) => name.toLowerCase() === '.wayline').sort();
  const tree = !rootsKnown
    ? { ok: false, stdout: '' }
    : aliases.length ? await git(['ls-tree', '-rz', '--full-tree', head, '--', ...aliases]) : { ok: true, stdout: '' };
  const records = (result, indexed) => {
    if (!result.ok || (result.stdout && !result.stdout.endsWith('\0'))) {
      return { state: 'unavailable', entries: [] };
    }
    const entries = [];
    for (const record of result.stdout.split('\0').filter(Boolean)) {
      const match = indexed
        ? /^(\d{6}) ([a-f0-9]+) ([0-3])\t([\s\S]+)$/.exec(record)
        : /^(\d{6}) (?:blob|tree|commit) ([a-f0-9]+)\t([\s\S]+)$/.exec(record);
      if (!match) {
        return { state: 'unavailable', entries: [] };
      }
      const path = indexed ? match[4] : match[3];
      if (path.split('/')[0].toLowerCase() === '.wayline') {
        entries.push({ mode: match[1], oid: match[2], stage: indexed ? Number(match[3]) : 0, path });
      }
    }
    const ambiguous = entries.some((entry) => {
      const [parent, file] = entry.path.split('/');
      return entry.stage !== 0 || parent !== '.wayline' || (file?.toLowerCase() === 'config.json' && file !== 'config.json');
    });
    return { state: ambiguous ? 'ambiguous' : 'available', entries: entries.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0) };
  };
  const headOwnership = { ...records(tree, false), roots: rootsKnown ? aliases : null };
  if (headOwnership.state === 'available' && aliases.some((name) => name !== '.wayline')) {
    headOwnership.state = 'ambiguous';
  }
  return { head: headOwnership, index: records(index, true) };
}

export async function inspectConfigurationIgnore(root, { run } = {}) {
  const result = await localGit(root, run)(['check-ignore', '-q', '--no-index', '--', '.wayline/config.json'],
    { acceptedExitCodes: [0, 1], rejectStderr: true });
  // Quiet check-ignore returns 1 for an effective negation as well as no match.
  // Only a normally completed, cleaned-up probe may establish either outcome.
  return { state: result.ok && !result.stdout && [0, 1].includes(result.exitCode)
    ? result.exitCode === 0 ? 'ignored' : 'not-ignored'
    : result.state === 'denied' ? 'denied' : 'unavailable' };
}

export function githubIdentity(remote) {
  let owner;
  let name;
  const scp = /^git@github\.com:([\w.-]+)\/([\w.-]+)$/.exec(remote);
  if (scp) {
    [, owner, name] = scp;
  } else {
    try {
      const url = new URL(remote);
      if (!['https:', 'ssh:'].includes(url.protocol) || url.hostname !== 'github.com' || url.port || url.search || url.hash) {
        return null;
      }
      const match = /^\/([\w.-]+)\/([\w.-]+)$/.exec(url.pathname);
      if (!match) {
        return null;
      }
      [, owner, name] = match;
    } catch {
      return null;
    }
  }
  name = name.replace(/\.git$/, '');
  if (!owner || !name || [owner, name].some((part) => part === '.' || part === '..')) {
    return null;
  }
  return `${owner}/${name}`.toLowerCase();
}

export async function inspectGit(directory, { base, run } = {}) {
  // Ignore inherited Git context, and disable fsmonitor (which may execute repo-configured code).
  const root = await localGit(directory, run)(['rev-parse', '--show-toplevel']);
  if (!root.ok) {
    return { state: root.state, root: null };
  }
  const cwd = root.stdout.replace(/\r?\n$/, '');
  const git = localGit(cwd, run);
  // Status can execute clean/process filters. M1a deliberately leaves dirty state unknown
  // instead of trying to reproduce arbitrary target transforms safely.
  const filters = await git(['config', '--null', '--name-only', '--get-regexp', '^filter\\..*\\.(clean|process)$']);
  const filtersAbsent = !filters.stdout && (filters.ok || (filters.exitCode === 1 && filters.cleanup === 'verified'));
  const [head, branch, status, files, remote] = await Promise.all([
    git(['rev-parse', '--verify', 'HEAD^{commit}']),
    git(['symbolic-ref', '--quiet', '--short', 'HEAD']),
    filtersAbsent
      ? git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=all'])
      : Promise.resolve({ ok: false, state: filters.ok ? 'unsupported' : filters.state, stdout: '' }),
    git(['ls-files', '--cached', '--others', '--exclude-standard', '--full-name', '-z']),
    git(['remote', 'get-url', 'origin']),
  ]);
  const baseRef = base ?? 'refs/remotes/origin/HEAD';
  const baseCommit = await git(['rev-parse', '--verify', '--end-of-options', `${baseRef}^{commit}`]);
  return {
    state: 'available',
    root: cwd,
    head: head.ok ? head.stdout.trim() : null,
    branch: branch.ok ? branch.stdout.trim() : null,
    base: { ref: baseRef, commit: baseCommit.ok ? baseCommit.stdout.trim() : null },
    dirty: status.ok ? status.stdout.length > 0 : null,
    files: files.ok ? [...new Set(files.stdout.split('\0').filter(Boolean))].sort() : [],
    filesState: files.ok ? 'available' : files.state,
    statusState: status.ok ? 'available' : status.state,
    repository: remote.ok ? githubIdentity(remote.stdout.trim()) : null,
  };
}
