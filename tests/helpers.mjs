import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export function git(root, ...args) {
  return execFileSync('git', ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'gc.auto=0', ...args],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export async function write(root, file, text) {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, file), text);
}

export async function repository(t, files = {}) {
  const root = await mkdtemp(join(tmpdir(), 'wayline-inspector-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, 'init', '--template=', '-b', 'main');
  git(root, 'config', 'user.name', 'Synthetic Test');
  git(root, 'config', 'user.email', 'synthetic@example.invalid');
  git(root, 'remote', 'add', 'origin', 'https://github.com/example/synthetic.git');
  for (const [file, text] of Object.entries({ 'README.md': '# Synthetic repository\n', ...files })) await write(root, file, text);
  git(root, 'add', '.'); git(root, 'commit', '-m', 'synthetic baseline');
  return root;
}

export const accessible = { inspectAccess: async () => ({ state: 'accessible', scope: 'repository-metadata', status: 200 }) };

export async function preservationSnapshot(root) {
  const result = {};
  async function walk(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const relative = `${prefix}${entry.name}`;
      if (entry.isDirectory()) await walk(join(directory, entry.name), `${relative}/`);
      else if (entry.isFile()) result[relative] = createHash('sha256').update(await readFile(join(directory, entry.name))).digest('hex');
    }
  }
  await walk(root);
  result['.git/index'] = createHash('sha256').update(await readFile(join(root, '.git/index'))).digest('hex');
  result['.git/config'] = await readFile(join(root, '.git/config'), 'utf8');
  result.status = git(root, 'status', '--porcelain=v1', '--untracked-files=all');
  return result;
}
