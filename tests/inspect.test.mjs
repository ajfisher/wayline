import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, symlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectRepository as inspectActual, renderReport } from '../src/inspect.mjs';
import { accessible, fixtureGit, git, repository, write, preservationSnapshot } from './helpers.mjs';

const inspectRepository = (directory, options) => inspectActual(directory, { git: fixtureGit, ...options });

const options = { base: 'main', github: accessible };

test('known repository: identity, base/head, controls, intent pointers and no authority claims', async (t) => {
  const root = await repository(t, {
    'AGENTS.md': 'Keep controls. [intent](docs/intent.md) https://github.com/example/synthetic/issues/4\n',
    'docs/intent.md': 'Synthetic intent only.\n',
    'docs/qa.md': 'Manual acceptance stays required.\n',
    '.github/review-policy.yml': 'custom-policy: untouched\n',
    '.github/workflows/ci.yml': 'name: synthetic-ci\n',
    'package.json': '{"scripts":{"test":"do-not-execute","qa":"also-do-not-execute"}}',
    '.wayline/config.json': '{"version":1}',
    'nested/CLAUDE.md': 'Keep nested guidance.\n',
  });
  const { inspection: report, metadata, version } = await inspectRepository(root, options);
  assert.equal(version, 1);
  assert.equal(report.repository.head, git(root, 'rev-parse', 'HEAD'));
  assert.equal(report.repository.base.commit, report.repository.head);
  assert.equal(report.repository.githubRepository, 'example/synthetic');
  assert.equal(report.repository.dirty, false);
  assert.equal(report.configuration.state, 'present');
  for (const role of ['guidance', 'workflow', 'policy', 'qa', 'intent', 'quality-tooling']) {
    assert(report.inventory.some((entry) => entry.roles.includes(role)));
  }
  assert(report.inventory.every((entry) => entry.preserve));
  assert.deepEqual(report.inventory.find((entry) => entry.path === 'package.json').scriptNames, ['qa', 'test']);
  assert(report.intentPointers.some((pointer) => pointer.target === 'docs/intent.md'));
  assert(report.intentPointers.some((pointer) => pointer.target === 'https://github.com/example/synthetic/issues/4'));
  assert(!JSON.stringify(report).includes('do-not-execute'));
  assert.equal(report.github.scope, 'repository-metadata');
  assert.equal(report.pass, undefined);
  assert.equal(metadata.modelCalls, 0);
  assert.equal(metadata.modelCost, 0);
  assert(metadata.elapsedMs >= 0);
  const human = renderReport({ inspection: report });
  assert(human.includes('not a gate assessment'));
  assert(human.includes('Intent pointers (discovered; targets unverified):'));
  const documentPointer = '  source: AGENTS.md | type: document | target: docs/intent.md';
  const issuePointer = '  source: AGENTS.md | type: github-work-item | target: https://github.com/example/synthetic/issues/4';
  assert(human.includes(documentPointer));
  assert(human.includes(issuePointer));
  assert(human.indexOf(documentPointer) < human.indexOf(issuePointer));
  assert(human.includes('Package script names (not executed):\n  package.json: qa, test'));
  assert(!human.includes('do-not-execute'));
  assert(!/[\p{Cc}\p{Cf}]/u.test(human.replaceAll('\n', '')));
});

test('inspection preserves all target files, Git index/config, scripts and dirty state; repeatable substantive output', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'Do not weaken controls.\n', '.github/workflows/ci.yml': 'required: true\n' });
  await write(root, 'untracked.txt', 'keep me');
  await write(root, 'AGENTS.md', 'Modified guidance must also stay unchanged.\n');
  const before = await preservationSnapshot(root);
  const first = await inspectRepository(root, options);
  const second = await inspectRepository(root, options);
  assert.deepEqual(first.inspection, second.inspection);
  assert.equal(renderReport(first), renderReport(second));
  assert.equal(first.inspection.repository.dirty, true);
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('no configuration or workflows is explicit uncertainty, without creating files', async (t) => {
  const root = await repository(t);
  const { inspection } = await inspectRepository(root, options);
  assert.equal(inspection.configuration.state, 'absent');
  assert(inspection.diagnostics.some((d) => d.code === 'CONFIG_ABSENT'));
  assert(inspection.diagnostics.some((d) => d.code === 'CI_UNKNOWN' && d.state === 'unknown'));
  const human = renderReport({ inspection });
  assert(human.includes('Intent pointers (discovered; targets unverified):\n  None discovered; coverage may be incomplete.'));
  assert(human.includes('Package script names (not executed):\n  None discovered; package content may be absent, unreadable or have no scripts.'));
  await assert.rejects(readFile(join(root, '.wayline/config.json')), { code: 'ENOENT' });
});

for (const [text, state, code] of [['{"version":2}', 'unsupported', 'CONFIG_VERSION_UNSUPPORTED'], ['{broken', 'invalid', 'CONFIG_INVALID'], ['[]', 'invalid', 'CONFIG_INVALID']]) {
  test(`configuration ${text} yields ${state}`, async (t) => {
    const root = await repository(t, { '.wayline/config.json': text });
    const { inspection } = await inspectRepository(root, options);
    assert.equal(inspection.configuration.state, state);
    assert(inspection.diagnostics.some((d) => d.code === code && d.severity === 'error'));
    assert.equal(await readFile(join(root, '.wayline/config.json'), 'utf8'), text);
  });
}

test('permission-denied control remains visible and distinct from absent config', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'Synthetic guidance' });
  const { createRepositoryReader } = await import('../src/files.mjs');
  const read = createRepositoryReader();
  const { inspection } = await inspectRepository(root, { ...options,
    readFile: (base, file) => file === 'AGENTS.md' ? { state: 'denied' } : read(base, file) });
  assert.equal(inspection.inventory.find((entry) => entry.path === 'AGENTS.md').state, 'denied');
  assert.equal(inspection.configuration.state, 'absent');
  assert(inspection.diagnostics.some((d) => d.state === 'denied' && d.path === 'AGENTS.md'));
});

test('ignored root guidance and workflows are discovered; target policy format is not interpreted', async (t) => {
  const root = await repository(t, { '.gitignore': 'AGENTS.md\n.github/\n' });
  await write(root, 'AGENTS.md', 'Keep existing ignored guidance.');
  await write(root, '.github/workflows/ci.yml', 'any arbitrary existing format');
  const { inspection } = await inspectRepository(root, options);
  assert(inspection.inventory.some((entry) => entry.path === 'AGENTS.md' && entry.state === 'present'));
  assert(inspection.inventory.some((entry) => entry.path === '.github/workflows/ci.yml' && entry.state === 'present'));
});

test('missing origin, missing base and detached HEAD remain explicit', async (t) => {
  const root = await repository(t);
  git(root, 'remote', 'remove', 'origin');
  git(root, 'checkout', '--detach');
  const { inspection } = await inspectRepository(root, { github: { inspectAccess: () => assert.fail('no inferred network target') } });
  assert.equal(inspection.repository.branch, null);
  assert.equal(inspection.repository.base.commit, null);
  assert.equal(inspection.repository.githubRepository, null);
  assert(inspection.diagnostics.some((d) => d.code === 'GITHUB_IDENTITY_UNKNOWN'));
  assert(inspection.diagnostics.some((d) => d.code === 'BASE_UNKNOWN'));
});

test('symlinked guidance and parent directories never expose external contents', async (t) => {
  const root = await repository(t);
  await symlink('/etc/passwd', join(root, 'AGENTS.md'));
  await symlink('/etc', join(root, '.wayline'));
  const { inspection } = await inspectRepository(root, options);
  assert.equal(inspection.inventory.find((entry) => entry.path === 'AGENTS.md').state, 'unsupported');
  assert.equal(inspection.configuration.state, 'unsupported');
  assert(!JSON.stringify(inspection).includes('root:'));
});

test('deleted tracked workflow is retained as absent, not silently dropped', async (t) => {
  const root = await repository(t, { '.github/workflows/ci.yml': 'synthetic CI' });
  await rm(join(root, '.github/workflows/ci.yml'));
  const { inspection } = await inspectRepository(root, options);
  assert.equal(inspection.inventory.find((entry) => entry.path === '.github/workflows/ci.yml').state, 'absent');
});

test('nested-directory invocation inspects the entire repository with root-relative paths', async (t) => {
  const root = await repository(t, { 'AGENTS.md': 'root guidance', 'nested/CLAUDE.md': 'nested guidance', 'nested/docs/spec.md': 'nested intent' });
  const top = await inspectRepository(root, options);
  const nested = await inspectRepository(join(root, 'nested'), options);
  assert.deepEqual(nested.inspection, top.inspection);
  assert(nested.inspection.inventory.some((entry) => entry.path === 'nested/CLAUDE.md' && entry.state === 'present'));
});

test('configured Git content filters cannot execute target commands during inspection', async (t) => {
  const root = await repository(t, { '.gitattributes': 'tracked.txt filter=synthetic\n', 'tracked.txt': 'initial' });
  git(root, 'config', 'filter.synthetic.clean', 'echo unsafe > filter-ran; cat');
  git(root, 'config', 'filter.synthetic.process', 'echo unsafe > process-ran');
  await write(root, 'tracked.txt', 'changed content');
  const { inspection } = await inspectRepository(root, options);
  assert.equal(inspection.repository.dirty, null);
  assert(inspection.diagnostics.some((d) => d.code === 'WORKTREE_STATE_UNKNOWN' && d.state === 'unsupported'));
  await assert.rejects(readFile(join(root, 'filter-ran')), { code: 'ENOENT' });
  await assert.rejects(readFile(join(root, 'process-ran')), { code: 'ENOENT' });
});

for (const state of ['denied', 'unavailable', 'not-requested']) {
  test(`GitHub ${state} is not repository health or control access`, async (t) => {
    const root = await repository(t);
    const { inspection } = await inspectRepository(root, { base: 'main', github: {
      inspectAccess: async () => ({ state, scope: 'repository-metadata', status: null }),
    } });
    assert.equal(inspection.github.state, state);
    assert(inspection.diagnostics.some((d) => d.code === 'GITHUB_ACCESS_UNKNOWN' && d.state === state));
  });
}

test('missing/non-repository path produces structured diagnostics without initialising it', async (t) => {
  const root = await repository(t);
  const { inspection } = await inspectRepository(join(root, 'does-not-exist'), options);
  assert.equal(inspection.repository, null);
  assert(inspection.diagnostics.some((d) => d.code === 'REPOSITORY_UNAVAILABLE' && d.severity === 'error'));
});

test('development entry point emits parseable JSON offline and rejects unknown command flags', async (t) => {
  const root = await repository(t);
  const output = execFileSync(process.execPath, ['scripts/inspect.mjs', root, '--json', '--offline', '--base', 'main'], { encoding: 'utf8' });
  const report = JSON.parse(output);
  assert.equal(report.inspection.github.state, 'not-requested');
  assert.equal(report.inspection.repository.head, git(root, 'rev-parse', 'HEAD'));
  assert.throws(() => execFileSync(process.execPath, ['scripts/inspect.mjs', '--apply'], { stdio: 'pipe' }), (error) => error.status === 2);
});

test('human output escapes repository-controlled terminal commands', async (t) => {
  const target = 'docs/spec-\u001b]52;clipboard\u0007.md';
  const root = await repository(t, {
    [target]: '[intent](intent.md)',
    'AGENTS.md': `[intent](${target})`,
    'package.json': JSON.stringify({ scripts: { 'qa-\u001b': 'do-not-execute' } }),
  });
  const report = await inspectRepository(root, options);
  const human = renderReport(report);
  assert(!human.includes('\u001b'));
  assert(!human.includes('\u0007'));
  assert(human.includes('\\u{1b}'));
  assert(human.includes('source: AGENTS.md | type: document | target: docs/spec-\\u{1b}]52;clipboard\\u{7}.md'));
  assert(human.includes('source: docs/spec-\\u{1b}]52;clipboard\\u{7}.md | type: document | target: docs/intent.md'));
  assert(human.includes('package.json: qa-\\u{1b}'));
  assert(!human.includes('do-not-execute'));
});
