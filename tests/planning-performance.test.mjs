import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { runCommand } from '../src/commands.mjs';
import { captureRepositoryState } from '../src/capture.mjs';
import { inspectGit, inspectConfigurationOwnership, inspectConfigurationIgnore } from '../src/git.mjs';
import { runReadCommand } from '../src/process.mjs';
import { git, repository } from './helpers.mjs';

// Opt in through the normal serial/resource-guarded runner. No large fixture in
// default CI. First run is process-cold, not a claim that OS caches were flushed.
test('planning performance: scoped ownership and explicit full-manifest ceiling',
  { skip: process.env.WAYLINE_PLANNING_PERF !== '1', timeout: 60_000 }, async (t) => {
    const count = 30_000;
    const root = await repository(t, {
      'AGENTS.md': 'Synthetic guidance; preserve controls.\n',
      '.github/workflows/custom.yml': 'synthetic: unchanged\n',
      '.wayline/notes.txt': 'existing path, unchanged\n',
    });
    await mkdir(join(root, 'unrelated'));
    const paths = [];
    console.log(`Preparing ${count} unrelated real tracked files (synthetic only).`);
    for (let index = 0; index < count; index++) {
      const file = `unrelated/item-${String(index).padStart(5, '0')}.txt`;
      paths.push(file);
      await writeFile(join(root, file), 'synthetic\n');
      if ((index + 1) % 10_000 === 0) {
        console.log(`Prepared ${index + 1} files.`);
      }
    }
    git(root, 'add', '.');
    git(root, 'commit', '--quiet', '-m', 'synthetic performance baseline');
    // Exact lower bounds for the former full-index/tree record formats (SHA-1
    // fixture). Both exceed 2 MiB even before adding the relevant control paths.
    const previousIndexBytes = paths.reduce((sum, file) => sum + Buffer.byteLength(`100644 ${'a'.repeat(40)} 0\t${file}\0`), 0);
    const previousTreeBytes = paths.reduce((sum, file) => sum + Buffer.byteLength(`100644 blob ${'a'.repeat(40)}\t${file}\0`), 0);
    assert(previousIndexBytes > 2 * 1024 * 1024);
    assert(previousTreeBytes > 2 * 1024 * 1024);
    console.log(JSON.stringify({ unrelatedTrackedPaths: count, previousIndexBytes, previousTreeBytes }));

    async function measure(label, expected) {
      const commands = [];
      const run = (phase) => async (command, args, options) => {
        const started = performance.now();
        const result = await runReadCommand(command, args, { ...options,
          env: { ...options.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
        commands.push({ phase, command: args[3], elapsedMs: Math.round((performance.now() - started) * 100) / 100,
          retainedStdoutBytes: Buffer.byteLength(result.stdout), ok: result.ok, state: result.state,
          expectedAbsence: phase === 'discovery' && args.includes('--get-regexp') && result.exitCode === 1
            && result.cleanup === 'verified' && !result.stdout });
        return result;
      };
      const indexBefore = await readFile(join(root, '.git/index'));
      const configBefore = await readFile(join(root, '.git/config'));
      const started = performance.now();
      const result = await runCommand(['plan', root, '--base', 'main', '--offline', '--json'], {
        capture: (directory, options) => captureRepositoryState(directory, { ...options,
          git: (directory, options) => inspectGit(directory, { ...options, run: run('discovery') }),
          ownership: (directory, options) => inspectConfigurationOwnership(directory, { ...options, run: run('ownership') }),
          ignore: (directory, options) => inspectConfigurationIgnore(directory, { ...options, run: run('ignore') }),
        }),
      });
      const elapsedMs = Math.round((performance.now() - started) * 100) / 100;
      const report = JSON.parse(result.stdout);
      const phases = Object.fromEntries(['discovery', 'ownership', 'ignore'].map((phase) => {
        const selected = commands.filter((item) => item.phase === phase);
        return [phase, { commands: selected.length,
          retainedStdoutBytes: selected.reduce((sum, item) => sum + item.retainedStdoutBytes, 0),
          summedCommandMs: Math.round(selected.reduce((sum, item) => sum + item.elapsedMs, 0) * 100) / 100 }];
      }));
      console.log(JSON.stringify({ label, elapsedMs, commands: commands.length, phases,
        failedCommands: commands.filter((item) => !item.ok && !item.expectedAbsence), status: report.proposal.status,
        renderedBytes: Buffer.byteLength(result.stdout) }));
      assert.equal(report.proposal.status, expected);
      assert.equal(result.exitCode, expected === 'proposed' ? 0 : 1);
      assert.equal(report.proposal.inputSnapshot.ownership.head.state, 'available');
      assert.equal(report.proposal.inputSnapshot.ownership.index.state, 'available');
      assert.equal(report.proposal.inputSnapshot.ownership.head.entries.length, 1);
      assert(phases.ownership.retainedStdoutBytes < 4096);
      assert.equal(report.metadata.modelCalls, 0);
      assert.equal(report.metadata.modelCost, 0);
      assert.deepEqual(await readFile(join(root, '.git/index')), indexBefore);
      assert.deepEqual(await readFile(join(root, '.git/config')), configBefore);
      assert.equal(git(root, 'status', '--porcelain=v1', '--untracked-files=all'), '');
      await assert.rejects(readFile(join(root, '.wayline/config.json')), { code: 'ENOENT' });
      if (expected === 'proposed') {
        const plan = report.proposal;
        assert.deepEqual(plan.operations, [{
          type: 'add', path: '.wayline/config.json', content: '{\n  "version": 1\n}\n', ruleId: 'wayline.config.bootstrap.v1',
          reason: 'Add the inert Wayline version marker without changing existing controls.', inputFingerprint: plan.inputFingerprint,
          inputSnapshot: plan.inputSnapshot.repository,
          preconditions: { destination: plan.inputSnapshot.destination, ownership: plan.inputSnapshot.ownership, ignore: { state: 'not-ignored' },
            files: plan.inputSnapshot.files, discovery: plan.inputSnapshot.discovery, manifestSha256: plan.inputSnapshot.manifestSha256 },
          preservationConstraints: [
            'Add only the allowlisted Wayline marker; preserve all existing paths and controls.',
            'Control semantics, enforcement and behavioural correctness remain unassessed.',
            'Fingerprints describe captured preconditions; unknown values are not wildcards or apply authority.',
            'Preview only: no target writes, scripts, GitHub mutations, enforcement or model calls.',
          ], prerequisites: [],
        }]);
        assert(commands.every((item) => item.ok || item.expectedAbsence));
      } else {
        assert.deepEqual(report.proposal.operations, []);
        assert.equal(report.proposal.inputSnapshot.discovery.files, 'unavailable');
        assert(report.proposal.prerequisites.includes('DISCOVERY_INCOMPLETE'));
        assert(commands.some((item) => item.phase === 'discovery' && item.command === 'ls-files' && !item.ok));
      }
      return report.proposal;
    }

    const first = await measure('short-paths first/cold', 'proposed');
    assert.deepEqual(await measure('short-paths warm-1', 'proposed'), first);
    assert.deepEqual(await measure('short-paths warm-2', 'proposed'), first);

    console.log('Extending unrelated paths beyond the unchanged full-manifest output cap.');
    const longName = `unrelated-${'x'.repeat(64)}`;
    await rename(join(root, 'unrelated'), join(root, longName));
    git(root, 'add', '-A');
    git(root, 'commit', '--quiet', '-m', 'synthetic oversized manifest');
    assert(paths.reduce((sum, file) => sum + Buffer.byteLength(file.replace('unrelated', longName)) + 1, 0) > 2 * 1024 * 1024);
    const oversized = await measure('long-paths first/cold', 'blocked');
    assert.deepEqual(await measure('long-paths warm', 'blocked'), oversized);
  });
