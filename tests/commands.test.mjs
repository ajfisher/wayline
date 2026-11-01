import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readlink, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { runCommand } from '../src/commands.mjs';
import { captureRepositoryState } from '../src/capture.mjs';
import { fixtureGit, fixtureOwnership, fixtureIgnore, repository, write, preservationSnapshot } from './helpers.mjs';

const adapters = { capture: (root, options) => captureRepositoryState(root, { ...options, git: fixtureGit, ownership: fixtureOwnership, ignore: fixtureIgnore }) };

test('invalid/write commands and help are handled before any capture or network access', async () => {
  const forbidden = { capture: () => assert.fail('must parse before collecting') };
  for (const args of [[], ['apply'], ['plan', '--apply'], ['init', '--write'], ['doctor', '--bad'], ['plan', 'one', 'two'], ['plan', '--base']]) {
    const result = await runCommand(args, forbidden);
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage:/);
  }
  assert.equal((await runCommand(['--help'], forbidden)).exitCode, 0);
  const result = await runCommand(['plan'], { capture: () => {
    throw new Error('secret raw failure');
  } });
  assert.equal(result.exitCode, 2);
  assert(!result.stderr.includes('secret'));
});

test('init/plan share exact proposals; doctor is diagnostic-only; human/JSON output and targets agree', async (t) => {
  const root = await repository(t, {
    'AGENTS.md': 'Keep controls. [intent](docs/intent.md)',
    'docs/intent.md': 'private source body must not be exported',
    '.github/workflows/custom.yml': 'unfamiliar convention',
    '.github/review-policy.yml': 'existing: mandatory',
    'docs/qa.md': 'existing manual QA',
    'package.json': '{"scripts":{"qa":"do-not-execute"}}',
  });
  const before = await preservationSnapshot(root);
  const results = [];
  for (const command of ['init', 'plan', 'doctor']) {
    const result = await runCommand([command, root, '--offline', '--base', 'main', '--json'], adapters);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.version, 1);
    assert.equal(report.command, command);
    assert.equal(report.metadata.modelCalls, 0);
    assert.equal(report.metadata.modelCost, 0);
    assert.equal(report.inspection.github.state, 'not-requested');
    assert(!result.stdout.includes('private source body'));
    assert(!result.stdout.includes('do-not-execute'));
    results.push(report);
  }
  assert.deepEqual(results[0].proposal, results[1].proposal);
  assert.equal(results[2].proposal, undefined);
  assert.equal(results[2].assessment.operations, undefined);
  assert.equal(results[2].assessment.status, 'proposed');
  const repeated = JSON.parse((await runCommand(['plan', root, '--offline', '--base', 'main', '--json'], adapters)).stdout);
  assert.deepEqual(repeated.proposal, results[1].proposal);
  const human = await runCommand(['plan', root, '--offline', '--base', 'main'], adapters);
  const operation = results[1].proposal.operations[0];
  for (const value of [operation.path, operation.content, operation.ruleId, operation.reason, operation.inputFingerprint,
    ...operation.preservationConstraints]) {
    assert(human.stdout.includes(value));
  }
  assert(!human.stdout.includes('do-not-execute'));
  assert.deepEqual(await preservationSnapshot(root), before);
  await assert.rejects(readFile(join(root, '.wayline/config.json')), { code: 'ENOENT' });
});

test('blocked CLI reports preserve symlink destination/target and expose matching prerequisites in both formats', async (t) => {
  const root = await repository(t, { 'outside/config.json': 'synthetic target, unchanged' });
  await symlink(join(root, 'outside'), join(root, '.wayline'));
  const json = await runCommand(['init', root, '--offline', '--json'], adapters);
  assert.equal(json.exitCode, 1);
  const report = JSON.parse(json.stdout);
  assert.equal(report.proposal.status, 'blocked');
  assert.deepEqual(report.proposal.operations, []);
  const human = await runCommand(['init', root, '--offline'], adapters);
  for (const item of report.proposal.diagnostics) {
    assert(human.stdout.includes(item.code));
    assert(human.stdout.includes(item.message));
  }
  for (const prerequisite of report.proposal.prerequisites) {
    assert(human.stdout.includes(prerequisite));
  }
  assert.equal(await readlink(join(root, '.wayline')), join(root, 'outside'));
  assert.equal(await readFile(join(root, 'outside/config.json'), 'utf8'), 'synthetic target, unchanged');
});

test('checked-in executable emits parseable JSON and escapes terminal-controlled paths', async (t) => {
  const root = await repository(t, { 'docs/spec-\u001b]52;clipboard\u0007.md': 'synthetic' });
  const output = execFileSync(process.execPath, ['bin/wayline.mjs', 'plan', root, '--offline', '--json'], { encoding: 'utf8', timeout: 5000 });
  assert.equal(JSON.parse(output).proposal.operations[0].content, '{\n  "version": 1\n}\n');
  const human = (await runCommand(['plan', root, '--offline'], adapters)).stdout;
  assert(!/[\p{Cc}\p{Cf}]/u.test(human.replaceAll('\n', '')));
  assert(human.includes('\\u{1b}'));
});

test('ignored destinations block init/plan and remain diagnostic-only in doctor, with matching human/JSON reasons', async (t) => {
  const root = await repository(t);
  await write(root, '.git/info/exclude', '.wayline/\n');
  const before = await preservationSnapshot(root);
  for (const command of ['init', 'plan', 'doctor']) {
    const json = await runCommand([command, root, '--offline', '--json'], adapters);
    const human = await runCommand([command, root, '--offline'], adapters);
    assert.equal(json.exitCode, 1);
    assert.equal(human.exitCode, 1);
    const report = JSON.parse(json.stdout);
    const assessment = report.proposal ?? report.assessment;
    assert.equal(assessment.status, 'blocked');
    assert.deepEqual(assessment.prerequisites, ['CONFIG_IGNORED']);
    assert(human.stdout.includes('CONFIG_IGNORED'));
    assert(human.stdout.includes(assessment.diagnostics[0].message));
    assert.deepEqual(assessment.operations, command === 'doctor' ? undefined : []);
  }
  assert.deepEqual(await preservationSnapshot(root), before);
});
