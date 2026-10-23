import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, readFile, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, repository, write } from './helpers.mjs';

const installer = await readFile(new URL('../scripts/install-hooks.mjs', import.meta.url), 'utf8');
const hook = await readFile(new URL('../.githooks/pre-commit', import.meta.url), 'utf8');
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const run = (root, command, args, extraEnv = {}) => execFileSync(command, args, {
  cwd: root, env: { ...env, ...extraEnv }, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
});
async function checkout(t) {
  const root = await repository(t, { 'scripts/install-hooks.mjs': installer, '.githooks/pre-commit': hook });
  await chmod(join(root, '.githooks/pre-commit'), 0o755);
  return root;
}

test('hook installation is explicit, local, idempotent and ignores inherited repository context', async (t) => {
  const root = await checkout(t);
  await write(root, '.git/hooks/pre-commit.sample', '#!/bin/sh\necho inactive-sample\n');
  const other = await repository(t);
  const otherConfig = await readFile(join(other, '.git/config'), 'utf8');
  run(root, process.execPath, ['scripts/install-hooks.mjs'], { GIT_DIR: join(other, '.git') });
  assert.equal(git(root, 'config', '--local', '--get', 'core.hooksPath'), '.githooks');
  assert.equal(await readFile(join(other, '.git/config'), 'utf8'), otherConfig);
  const config = await readFile(join(root, '.git/config'), 'utf8');
  run(root, process.execPath, ['scripts/install-hooks.mjs']);
  assert.equal(await readFile(join(root, '.git/config'), 'utf8'), config);
});

test('hook installation preserves an existing hooksPath', async (t) => {
  const root = await checkout(t);
  git(root, 'config', '--local', 'core.hooksPath', 'custom-hooks');
  const config = await readFile(join(root, '.git/config'), 'utf8');
  assert.throws(() => run(root, process.execPath, ['scripts/install-hooks.mjs']), /Existing core.hooksPath preserved/);
  assert.equal(await readFile(join(root, '.git/config'), 'utf8'), config);
});

for (const name of ['pre-commit', 'commit-msg', 'pre-push']) {
  test(`hook installation preserves an existing default ${name} hook`, async (t) => {
    const root = await checkout(t);
    await write(root, `.git/hooks/${name}`, '#!/bin/sh\necho existing-control\n');
    const config = await readFile(join(root, '.git/config'), 'utf8');
    assert.throws(() => run(root, process.execPath, ['scripts/install-hooks.mjs']), /Existing Git hooks preserved/);
    assert.equal(await readFile(join(root, '.git/config'), 'utf8'), config);
    assert.equal(await readFile(join(root, `.git/hooks/${name}`), 'utf8'), '#!/bin/sh\necho existing-control\n');
  });
}

test('hook installation declines shared linked-worktree configuration', async (t) => {
  const root = await checkout(t);
  const linked = join(root, 'linked');
  git(root, 'worktree', 'add', '--detach', linked);
  const config = await readFile(join(root, '.git/config'), 'utf8');
  for (const directory of [root, linked]) {
    assert.throws(() => run(directory, process.execPath, ['scripts/install-hooks.mjs']), /Linked worktrees share configuration/);
  }
  assert.equal(await readFile(join(root, '.git/config'), 'utf8'), config);
});

test('pre-commit rejects lint errors and partially staged fixes without mutating files or index', async (t) => {
  const root = await repository(t, {
    '.gitignore': 'eslint.config.js\nnode_modules/\n',
    '.githooks/pre-commit': hook,
    'package.json': '{"type":"module","scripts":{"lint":"eslint . --max-warnings 0"}}',
    'eslint.config.mjs': await readFile(new URL('../eslint.config.mjs', import.meta.url), 'utf8'),
    'example.mjs': 'export const value = 0;\n',
  });
  await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(root, 'node_modules'));
  await chmod(join(root, '.githooks/pre-commit'), 0o755);
  git(root, 'config', '--local', 'core.hooksPath', '.githooks');
  await write(root, 'example.mjs', 'const unused = 1;\n');
  git(root, 'add', 'example.mjs');
  const invoke = () => run(root, 'git', ['-c', 'commit.gpgsign=false', 'commit', '-m', 'synthetic hook validation']);
  assert.throws(invoke, (error) => error.status === 1 && `${error.stdout}${error.stderr}`.includes('no-unused-vars'));
  await write(root, 'eslint.config.js', 'export default [{ files: ["**/*.mjs"], rules: {} }];\n');
  assert.throws(invoke, /Stage or remove untracked/);
  await rm(join(root, 'eslint.config.js'));
  await write(root, 'example.mjs', 'export const value = 1;\n');
  const index = await readFile(join(root, '.git/index'));
  assert.throws(invoke, /Stage or stash/);
  assert.deepEqual(await readFile(join(root, '.git/index')), index);
  assert.equal(await readFile(join(root, 'example.mjs'), 'utf8'), 'export const value = 1;\n');
  git(root, 'add', 'example.mjs');
  invoke();
});
