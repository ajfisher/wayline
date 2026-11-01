import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, symlink, readFile, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { captureRepositoryState } from '../src/capture.mjs';
import { inspectRepository } from '../src/inspect.mjs';
import { createRepositoryReader } from '../src/files.mjs';
import { inspectConfigurationIgnore, inspectConfigurationOwnership } from '../src/git.mjs';
import { accessible, fixtureGit, fixtureOwnership, fixtureIgnore, repository, write, git, preservationSnapshot } from './helpers.mjs';

const captureOptions = { base: 'main', git: fixtureGit, ownership: fixtureOwnership, ignore: fixtureIgnore, github: accessible };

test('capture retains private config and destination facts without changing M1a projection or target', async (t) => {
  const root = await repository(t, { '.wayline/config.json': '{"version":1,"private":"do-not-export"}', 'AGENTS.md': 'synthetic controls' });
  const before = await preservationSnapshot(root);
  let calls = 0;
  const captured = await captureRepositoryState(root, { ...captureOptions, github: { inspectAccess: async (...args) => {
    calls++;
    return accessible.inspectAccess(...args);
  } } });
  assert.equal(calls, 1);
  assert.equal(captured.state.stable, true);
  assert(captured.state.configuration.text.includes('do-not-export'));
  assert(!JSON.stringify(captured.report).includes('do-not-export'));
  assert.deepEqual(captured.report.inspection, (await inspectRepository(root, captureOptions)).inspection);
  assert.deepEqual(captured.state.destination, { parent: { state: 'present', type: 'directory' }, file: { state: 'present', type: 'file' }, nestedRepository: false });
  for (const source of ['head', 'index']) {
    assert(captured.state.ownership[source].entries.some((entry) => entry.path === '.wayline/config.json'));
  }
  assert.deepEqual(await preservationSnapshot(root), before);
});

for (const staged of [false, true]) {
  test(`capture retains ownership of ${staged ? 'staged' : 'unstaged'} configuration deletion`, async (t) => {
    const root = await repository(t, { '.wayline/config.json': '{"version":1}' });
    await rm(join(root, '.wayline/config.json'));
    if (staged) {
      git(root, 'add', '-u');
    }
    const { state } = await captureRepositoryState(root, captureOptions);
    assert.equal(state.destination.file.state, 'absent');
    assert.equal(state.ownership.head.entries.length, 1);
    assert.equal(state.ownership.index.entries.length, staged ? 0 : 1);
    assert.equal(state.stable, true);
  });
}

for (const kind of ['missing', 'file', 'symlink', 'directory', 'case-alias', 'nested-repository', 'bare-repository']) {
  test(`destination captures ${kind} without following unsafe paths`, async (t) => {
    const root = await repository(t);
    if (kind === 'file') {
      await write(root, '.wayline', 'keep this file');
    } else if (kind === 'symlink') {
      await symlink('/etc', join(root, '.wayline'));
    } else if (kind === 'case-alias') {
      await mkdir(join(root, '.Wayline'));
    } else if (kind === 'bare-repository') {
      git(root, 'init', '--bare', join(root, '.wayline'));
    } else if (['directory', 'nested-repository'].includes(kind)) {
      await mkdir(join(root, '.wayline'));
      if (kind === 'directory') {
        await mkdir(join(root, '.wayline/config.json'));
      } else {
        await write(root, '.wayline/.git', 'not read');
      }
    }
    const { state } = await captureRepositoryState(root, captureOptions);
    if (kind === 'missing') {
      assert.equal(state.destination.parent.state, 'absent');
    } else if (kind === 'case-alias') {
      assert.equal(state.destination.parent.state, 'ambiguous');
    } else if (['nested-repository', 'bare-repository'].includes(kind)) {
      assert.equal(state.destination.nestedRepository, true);
    } else if (kind === 'directory') {
      assert.equal(state.destination.file.type, 'directory');
    } else {
      assert.equal(state.destination.parent.type, kind);
    }
    if (kind === 'file') {
      assert.equal(await readFile(join(root, '.wayline'), 'utf8'), 'keep this file');
    }
  });
}

test('capture detects an already-dirty control changing between reads', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'original' });
  await write(root, 'AGENTS.md', 'first dirty version');
  const reader = createRepositoryReader();
  let reads = 0;
  const { state } = await captureRepositoryState(root, { ...captureOptions, readFile: async (base, file) => {
    const result = await reader(base, file);
    if (file === 'AGENTS.md' && ++reads === 1) {
      await write(root, file, 'second dirty version');
    }
    return result;
  } });
  assert.equal(state.repository.dirty, true);
  assert.equal(state.stable, false);
});

for (const alias of ['.Wayline/config.json', '.wayline/Config.JSON']) {
  test(`capture retains deleted case alias ${alias} as ambiguous ownership`, async (t) => {
    const root = await repository(t, { [alias]: '{"version":1}' });
    await rm(join(root, alias));
    git(root, 'add', '-u');
    const { state } = await captureRepositoryState(root, captureOptions);
    assert.equal(state.ownership.head.state, 'ambiguous');
    assert(state.ownership.head.entries.some((entry) => entry.path === alias));
  });
}

test('capture detects destination creation after observed absence and performs no retry', async (t) => {
  const root = await repository(t);
  const { inspectDestination } = await import('../src/destination.mjs');
  let checks = 0;
  const { state } = await captureRepositoryState(root, { ...captureOptions, destination: async (...args) => {
    const result = await inspectDestination(...args);
    if (++checks === 1) {
      await write(root, '.wayline/config.json', '{"version":1}');
    }
    return result;
  } });
  assert.equal(state.stable, false);
  assert.equal(checks, 2);
});

for (const [kind, expected] of [
  ['parent', 'ignored'], ['exact', 'ignored'], ['negation', 'not-ignored'],
  ['info-exclude', 'ignored'], ['excludes-file', 'ignored'], ['absent-parent', 'not-ignored'], ['untracked-parent', 'not-ignored'],
]) {
  test(`capture observes effective destination ignore status: ${kind}`, async (t) => {
    const root = await repository(t);
    if (kind === 'parent') {
      await write(root, '.gitignore', '.wayline/\n');
    } else if (kind === 'exact') {
      await write(root, '.gitignore', '.wayline/config.json\n');
    } else if (kind === 'negation') {
      await write(root, '.gitignore', '.wayline/*\n!.wayline/config.json\n');
    } else if (kind === 'info-exclude') {
      await write(root, '.git/info/exclude', '.wayline/config.json\n');
    } else if (kind === 'excludes-file') {
      await write(root, 'synthetic-excludes', '.wayline/config.json\n');
      git(root, 'config', 'core.excludesFile', join(root, 'synthetic-excludes'));
    } else if (kind === 'untracked-parent') {
      await write(root, '.wayline/notes.txt', 'preserved');
    }
    const before = await preservationSnapshot(root);
    const { state } = await captureRepositoryState(root, captureOptions);
    assert.deepEqual(state.ignore, { state: expected });
    assert.equal(state.stable, true);
    assert.deepEqual(await preservationSnapshot(root), before);
    await assert.rejects(readFile(join(root, '.wayline/config.json')), { code: 'ENOENT' });
  });
}

test('ignore changes during capture are unstable even while manifest and dirty boolean stay unchanged', async (t) => {
  const root = await repository(t, { '.gitignore': '# baseline\n' });
  await write(root, '.gitignore', '# already dirty\n');
  let calls = 0;
  const { state } = await captureRepositoryState(root, { ...captureOptions, ignore: async (...args) => {
    const result = await fixtureIgnore(...args);
    if (++calls === 1) {
      await write(root, '.gitignore', '.wayline/config.json\n');
    }
    return result;
  } });
  assert.equal(state.repository.dirty, true);
  assert.equal(state.ignore.state, 'not-ignored');
  assert.equal(state.stable, false);
  assert.equal(calls, 2);
});

test('unreadable ignore source cannot establish not-ignored', { skip: process.getuid?.() === 0 }, async (t) => {
  const root = await repository(t, { '.gitignore': '.wayline/\n' });
  const file = join(root, '.gitignore');
  await chmod(file, 0);
  try {
    const { state } = await captureRepositoryState(root, captureOptions);
    assert(['denied', 'unavailable'].includes(state.ignore.state));
  } finally {
    await chmod(file, 0o644);
  }
});

test('ignore probe accepts only normal quiet exit 0/1 and keeps failures unknown', async () => {
  for (const result of [
    { ok: true, exitCode: 0, stdout: '', state: 'available' },
    { ok: true, exitCode: 1, stdout: '', state: 'available' },
    { ok: false, exitCode: 1, stdout: '', state: 'unavailable' },
    { ok: false, exitCode: 128, stdout: '', state: 'denied' },
    { ok: true, exitCode: 0, stdout: 'unexpected', state: 'available' },
  ]) {
    const observed = await inspectConfigurationIgnore('/synthetic', { run: async (command, args, options) => {
      assert.equal(command, 'git');
      assert.deepEqual(args.slice(3), ['check-ignore', '-q', '--no-index', '--', '.wayline/config.json']);
      assert.deepEqual(options.acceptedExitCodes, [0, 1]);
      assert.equal(options.rejectStderr, true);
      assert.equal(options.env.GIT_OPTIONAL_LOCKS, '0');
      return result;
    } });
    assert.equal(observed.state, result.ok && !result.stdout
      ? result.exitCode === 0 ? 'ignored' : 'not-ignored'
      : result.state === 'denied' ? 'denied' : 'unavailable');
  }
});

test('scoped ownership preserves parent file, symlink and gitlink metadata', async (t) => {
  for (const mode of ['100644', '120000', '160000']) {
    const root = await repository(t);
    const oid = git(root, 'rev-parse', mode === '160000' ? 'HEAD' : 'HEAD:README.md');
    git(root, 'update-index', '--add', '--cacheinfo', `${mode},${oid},.wayline`);
    git(root, 'commit', '-m', 'synthetic owned parent');
    const ownership = await fixtureOwnership(root, { head: git(root, 'rev-parse', 'HEAD') });
    for (const source of ['head', 'index']) {
      assert.equal(ownership[source].state, 'available');
      assert.deepEqual(ownership[source].entries, [{ mode, oid, stage: 0, path: '.wayline' }]);
    }
  }
});

test('scoped ownership retains conflict stages and excludes neighbouring namespaces', async (t) => {
  const root = await repository(t, { '.Wayline/config.json': 'synthetic', '.wayline-other/notes': 'unrelated' });
  const head = git(root, 'rev-parse', 'HEAD');
  const oid = git(root, 'rev-parse', 'HEAD:README.md');
  const actual = await fixtureOwnership(root, { head });
  assert(actual.index.entries.every((entry) => entry.path.startsWith('.Wayline/')));
  assert.equal(actual.index.state, 'ambiguous');
  const { runReadCommand } = await import('../src/process.mjs');
  // Inject only the command result to cover all stages without an actual merge.
  const ownership = await inspectConfigurationOwnership(root, { head, run: async (command, args, options) => {
    if (args.includes('ls-files')) {
      assert.deepEqual(args.slice(3), ['ls-files', '--stage', '-z', '--', ':(icase).wayline']);
      return { ok: true, stdout: [1, 2, 3].map((stage) => `100644 ${oid} ${stage}\t.wayline/config.json\0`).join('') };
    }
    assert(!args.includes(':(icase).wayline'), 'ls-tree has no icase pathspec support');
    return runReadCommand(command, args, { ...options, env: { ...options.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  } });
  assert.equal(ownership.head.state, 'ambiguous');
  assert.deepEqual(ownership.head.roots, ['.Wayline']);
  assert.equal(ownership.index.state, 'ambiguous');
  assert.deepEqual(ownership.index.entries.map((entry) => entry.stage), [1, 2, 3]);
  assert(ownership.head.entries.every((entry) => entry.path.startsWith('.Wayline/')));
});

test('incomplete root enumeration or targeted lookup cannot establish HEAD ownership', async () => {
  for (const failAt of ['roots', 'targeted', 'unterminated']) {
    const ownership = await inspectConfigurationOwnership('/synthetic', { head: 'a'.repeat(40), run: async (_command, args) => {
      if (args.includes('ls-files')) {
        return { ok: true, stdout: '' };
      }
      if (args.includes('--name-only')) {
        return { ok: failAt !== 'roots', stdout: failAt === 'unterminated' ? '.wayline' : '.wayline\0' };
      }
      assert.equal(failAt, 'targeted');
      return { ok: false, stdout: '' };
    } });
    assert.equal(ownership.head.state, 'unavailable');
    assert.equal(ownership.index.state, 'available');
  }
});
