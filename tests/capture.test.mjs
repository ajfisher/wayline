import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, symlink, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { captureRepositoryState } from '../src/capture.mjs';
import { inspectRepository } from '../src/inspect.mjs';
import { createRepositoryReader } from '../src/files.mjs';
import { accessible, fixtureGit, fixtureOwnership, repository, write, git, preservationSnapshot } from './helpers.mjs';

const captureOptions = { base: 'main', git: fixtureGit, ownership: fixtureOwnership, github: accessible };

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
