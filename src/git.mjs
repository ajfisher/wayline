import { runReadCommand } from './process.mjs';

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

export async function inspectGit(directory, { base, run = runReadCommand } = {}) {
  // Ignore inherited Git context, and disable fsmonitor (which may execute repo-configured code).
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_OPTIONAL_LOCKS = '0';
  let cwd = directory;
  const git = (args) => run('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], { cwd, env });
  const root = await git(['rev-parse', '--show-toplevel']);
  if (!root.ok) {
    return { state: root.state, root: null };
  }
  cwd = root.stdout.replace(/\r?\n$/, '');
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
