import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, symlink, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { captureRepositoryState } from '../src/capture.mjs';
import { reconcileRepository } from '../src/reconcile.mjs';
import { createRepositoryReader } from '../src/files.mjs';
import { accessible, fixtureGit, fixtureOwnership, fixtureIgnore, repository, write, git, preservationSnapshot } from './helpers.mjs';

const options = { base: 'main', git: fixtureGit, ownership: fixtureOwnership, ignore: fixtureIgnore, github: accessible };
const capture = async (root, overrides) => (await captureRepositoryState(root, { ...options, ...overrides })).state;
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('safe bootstrap emits only the exact inert addition and descriptive preconditions, deterministically', async (t) => {
  const root = await repository(t, { '.github/workflows/custom.yml': 'unfamiliar: preserved', 'package.json': '{"scripts":{"test":"do-not-execute"}}',
    'confidential-data-name.csv': 'not inspected or exported' });
  const before = await preservationSnapshot(root);
  const state = freeze(await capture(root));
  const original = JSON.stringify(state);
  const plan = reconcileRepository(state);
  assert.equal(plan.status, 'proposed');
  assert.equal(plan.version, 1);
  assert.equal(plan.operations.length, 1);
  const operation = plan.operations[0];
  assert.equal(operation.type, 'add');
  assert.equal(operation.path, '.wayline/config.json');
  assert.equal(operation.content, '{\n  "version": 1\n}\n');
  assert.equal(operation.ruleId, 'wayline.config.bootstrap.v1');
  assert.equal(operation.inputFingerprint, plan.inputFingerprint);
  assert.match(operation.inputFingerprint, /^sha256:[a-f0-9]{64}$/);
  assert.equal(operation.inputSnapshot.head, git(root, 'rev-parse', 'HEAD'));
  assert.equal(operation.preconditions.destination.parent.state, 'absent');
  assert.equal(operation.preconditions.destination.file.state, 'absent');
  assert.deepEqual(operation.preconditions.ownership.head.entries, []);
  assert.deepEqual(operation.preconditions.ignore, { state: 'not-ignored' });
  assert(operation.preconditions.files.some((file) => file.path === '.github/workflows/custom.yml' && file.sha256));
  assert(operation.preservationConstraints.some((item) => item.includes('Preview only')));
  assert.deepEqual(operation.prerequisites, []);
  assert(!JSON.stringify(plan).includes('do-not-execute'));
  assert(!JSON.stringify(plan).includes('confidential-data-name'));
  assert.equal(JSON.stringify(reconcileRepository(state)), JSON.stringify(plan));
  assert.equal(JSON.stringify(state), original);
  assert.deepEqual(await preservationSnapshot(root), before);
});

for (const [text, status, code] of [
  ['{"version":1}', 'noop', null],
  ['{"version":1,"authority":"untrusted"}', 'noop', 'CONFIG_FIELDS_UNINTERPRETED'],
  ['{"version":2}', 'blocked', 'CONFIG_UNSUPPORTED'],
  ['{broken', 'blocked', 'CONFIG_INVALID'],
  ['{"version":2,"version":1}', 'blocked', 'CONFIG_AMBIGUOUS'],
  ['{"version":1,"ver\\u0073ion":1}', 'blocked', 'CONFIG_AMBIGUOUS'],
  ['{"version":1,"other":{"version":2}}', 'noop', 'CONFIG_FIELDS_UNINTERPRETED'],
]) {
  test(`existing configuration ${text} is preserved as ${status}`, async (t) => {
    const root = await repository(t, { '.wayline/config.json': text });
    const result = reconcileRepository(await capture(root));
    assert.equal(result.status, status);
    assert.deepEqual(result.operations, []);
    if (code) {
      assert(result.diagnostics.some((item) => item.code === code));
    }
    assert.equal(await readFile(join(root, '.wayline/config.json'), 'utf8'), text);
    assert(!JSON.stringify(result).includes('untrusted'));
  });
}

for (const kind of ['parent-file', 'parent-symlink', 'destination-directory', 'nested-repository', 'bare-repository', 'staged-deletion', 'unstaged-deletion']) {
  test(`no operation for ${kind}`, async (t) => {
    const deleted = kind.endsWith('deletion');
    const root = await repository(t, deleted ? { '.wayline/config.json': '{"version":1}' } : {});
    if (deleted) {
      await rm(join(root, '.wayline/config.json'));
      if (kind === 'staged-deletion') {
        git(root, 'add', '-u');
      }
    } else if (kind === 'parent-file') {
      await write(root, '.wayline', 'existing');
    } else if (kind === 'parent-symlink') {
      await symlink('/etc', join(root, '.wayline'));
    } else if (kind === 'destination-directory') {
      await mkdir(join(root, '.wayline/config.json'), { recursive: true });
    } else if (kind === 'bare-repository') {
      git(root, 'init', '--bare', join(root, '.wayline'));
    } else {
      await write(root, '.wayline/.git', 'not inspected');
    }
    const result = reconcileRepository(await capture(root));
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.operations, []);
    assert(result.prerequisites.includes(deleted ? 'CONFIG_TRACKED_DELETION' : 'DESTINATION_UNSAFE'));
  });
}

test('unreadable controls block while absent/unrecognised CI and missing base/origin remain advisory', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'keep' });
  git(root, 'remote', 'remove', 'origin');
  const local = await capture(root, { base: 'missing' });
  assert.equal(local.repository.base.commit, null);
  assert.equal(reconcileRepository(local).status, 'proposed');
  const reader = createRepositoryReader();
  const denied = await capture(root, { readFile: (base, file) => file === 'AGENTS.md' ? { state: 'denied' } : reader(base, file) });
  assert.equal(reconcileRepository(denied).status, 'blocked');
  assert(reconcileRepository(denied).diagnostics.some((item) => item.code === 'CONTROL_NOT_FINGERPRINTED' && item.path === 'AGENTS.md'));
  const incomplete = { ...local, discovery: { ...local.discovery, files: 'unavailable' } };
  assert.equal(reconcileRepository(incomplete).status, 'blocked');
  const unknownDirty = { ...local, repository: { ...local.repository, dirty: null } };
  assert.equal(reconcileRepository(unknownDirty).status, 'proposed');
});

for (const alias of ['.Wayline/config.json', '.wayline/Config.JSON']) {
  test(`deleted owned alias ${alias} cannot become a first-time addition`, async (t) => {
    const root = await repository(t, { [alias]: '{"version":1}' });
    await rm(join(root, alias));
    git(root, 'add', '-u');
    const result = reconcileRepository(await capture(root));
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.operations, []);
    assert(result.prerequisites.includes('OWNERSHIP_UNKNOWN'));
  });
}

test('fingerprints bind dirty control contents, manifest, HEAD and destination, but not metadata access', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'original' });
  await write(root, 'AGENTS.md', 'dirty one');
  const first = reconcileRepository(await capture(root));
  await write(root, 'AGENTS.md', 'dirty two');
  const second = reconcileRepository(await capture(root));
  assert.notEqual(first.inputFingerprint, second.inputFingerprint);
  await write(root, 'docs/qa.md', 'extra control');
  const third = reconcileRepository(await capture(root));
  assert.notEqual(second.inputFingerprint, third.inputFingerprint);
  await rm(join(root, 'docs/qa.md'));
  assert.equal(reconcileRepository(await capture(root)).inputFingerprint, second.inputFingerprint);
  git(root, 'commit', '--allow-empty', '-m', 'new snapshot');
  const fourth = reconcileRepository(await capture(root));
  assert.notEqual(second.inputFingerprint, fourth.inputFingerprint);
  await mkdir(join(root, '.wayline'));
  const fifth = reconcileRepository(await capture(root));
  assert.notEqual(fourth.inputFingerprint, fifth.inputFingerprint);
  const denied = await capture(root, { github: { inspectAccess: async () => ({ state: 'denied', scope: 'repository-metadata', status: 403 }) } });
  assert.equal(reconcileRepository(denied).inputFingerprint, fifth.inputFingerprint);
  assert.equal(reconcileRepository({ ...denied, stable: false }).status, 'blocked');
});

for (const [pattern, status] of [['.wayline/\n', 'blocked'], ['.wayline/config.json\n', 'blocked'], ['.wayline/*\n!.wayline/config.json\n', 'proposed']]) {
  test(`effective ignore rules ${JSON.stringify(pattern)} produce ${status} without writes`, async (t) => {
    const root = await repository(t, { '.gitignore': pattern });
    const before = await preservationSnapshot(root);
    const state = freeze(await capture(root));
    const plan = reconcileRepository(state);
    assert.equal(plan.status, status);
    if (status === 'blocked') {
      assert.deepEqual(plan.operations, []);
      assert.deepEqual(plan.prerequisites, ['CONFIG_IGNORED']);
    } else {
      assert.equal(plan.operations[0].content, '{\n  "version": 1\n}\n');
      assert.deepEqual(plan.operations[0].preconditions.ignore, { state: 'not-ignored' });
    }
    assert.deepEqual(reconcileRepository(state), plan);
    assert.deepEqual(await preservationSnapshot(root), before);
  });
}

test('unknown ignore status fails closed and effective ignore facts bind fingerprint/preconditions', async (t) => {
  const root = await repository(t);
  const safe = freeze(await capture(root));
  const original = JSON.stringify(safe);
  const baseline = reconcileRepository(safe);
  for (const ignore of [undefined, { state: 'unknown' }, { state: 'unavailable' }, { state: 'denied' }, { state: 'ignored' }]) {
    const state = { ...safe, ignore };
    const plan = reconcileRepository(state);
    assert.equal(plan.status, 'blocked');
    assert.deepEqual(plan.operations, []);
    assert(plan.prerequisites.includes(ignore?.state === 'ignored' ? 'CONFIG_IGNORED' : 'CONFIG_IGNORE_UNKNOWN'));
    assert.notEqual(plan.inputFingerprint, baseline.inputFingerprint);
  }
  const failedCapture = await capture(root, { ignore: async () => ({ state: 'unavailable' }) });
  assert.equal(failedCapture.stable, true);
  assert.equal(reconcileRepository(failedCapture).status, 'blocked');
  assert.equal(JSON.stringify(safe), original);
});

test('ignore changing between passes cannot produce a stable addition', async (t) => {
  const root = await repository(t);
  let calls = 0;
  const state = await capture(root, { ignore: async () => ({ state: ++calls === 1 ? 'not-ignored' : 'ignored' }) });
  const plan = reconcileRepository(state);
  assert.equal(state.stable, false);
  assert.equal(plan.status, 'blocked');
  assert.deepEqual(plan.operations, []);
  assert(plan.prerequisites.includes('SNAPSHOT_UNSTABLE'));
});

test('existing recognised configuration remains a preserved no-op even if ignored', async (t) => {
  const root = await repository(t, { '.wayline/config.json': '{"version":1}' });
  await write(root, '.gitignore', '.wayline/\n');
  const plan = reconcileRepository(await capture(root));
  assert.equal(plan.status, 'noop');
  assert.deepEqual(plan.operations, []);
});
