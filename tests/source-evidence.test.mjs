import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { parseSourceLocator, readSourceReferences } from '../src/source-evidence.mjs';
import { accessible, fixtureGit, git, preservationSnapshot, repository, write } from './helpers.mjs';

const options = { base: 'main', git: fixtureGit, github: accessible };
const inspect = (root, inputs, extra) => inspectRepository(root, { ...options, ...extra, evidence: {
  sources: inputs.map(parseSourceLocator), commit: extra?.commit,
} });

test('source evidence binds a literal committed path and inclusive range without reading dirty source', async (t) => {
  const path = 'src/literal[1].txt';
  const root = await repository(t, { [path]: 'private-blob-marker\r\nsecond\r\nlast' });
  const commit = git(root, 'rev-parse', 'HEAD');
  const blob = git(root, 'rev-parse', `HEAD:${path}`);
  await write(root, path, 'different working-tree text');
  const before = await preservationSnapshot(root);
  const baseline = await inspectRepository(root, options);
  const { inspection, evidence, metadata } = await inspect(root, [`${path}:2-3`]);
  assert.equal(baseline.evidence, undefined);
  assert.deepEqual(inspection, baseline.inspection);
  assert.equal(inspection.repository.dirty, true);
  assert.deepEqual(evidence.sources, [{
    type: 'source', reference: { subject: { repository: 'example/synthetic', commit }, path, startLine: 2, endLine: 3 },
    observed: { commit, path, blob, mode: '100644', lineCount: 3 },
    validation: 'valid', resolution: 'resolved', binding: 'matched', freshness: 'current', execution: 'not-applicable',
    provenance: 'verified', correspondence: 'unknown', diagnostic: null,
  }]);
  assert.equal(metadata.modelCalls, 0);
  assert.equal(metadata.modelCost, 0);
  assert(!JSON.stringify(evidence).includes('private-blob-marker'));
  const human = renderReport({ inspection, evidence });
  assert(human.includes(`${path}:2-3`));
  assert(human.includes(blob));
  assert(human.includes('publication to GitHub is unverified'));
  assert(human.includes('correspondence is unknown'));
  assert.deepEqual((await inspect(root, [`${path}:2-3`])).evidence, evidence);
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('historical evidence ignores replacement objects and remains stale against local HEAD', async (t) => {
  const root = await repository(t, { 'tracked.txt': 'one\ntwo\n' });
  const commit = git(root, 'rev-parse', 'HEAD');
  const blob = git(root, 'rev-parse', 'HEAD:tracked.txt');
  await write(root, 'tracked.txt', 'replacement\n');
  git(root, 'add', 'tracked.txt');
  git(root, 'commit', '-m', 'new head');
  git(root, 'replace', blob, git(root, 'rev-parse', 'HEAD:tracked.txt'));
  const { evidence } = await inspect(root, ['tracked.txt:2'], { commit });
  assert.equal(evidence.sources[0].observed.blob, blob);
  assert.equal(evidence.sources[0].observed.lineCount, 2);
  assert.equal(evidence.sources[0].binding, 'matched');
  assert.equal(evidence.sources[0].freshness, 'stale');
  assert.equal(evidence.target.current.head, git(root, 'rev-parse', 'HEAD'));
});

test('source inspection distinguishes absent paths/ranges, unsupported blobs, and malformed references', async (t) => {
  const root = await repository(t, { 'nested/lines': 'one\n', 'oversized': 'z'.repeat(128 * 1024 + 1) });
  await symlink('nested/lines', join(root, 'link'));
  await writeFile(join(root, 'non-utf8'), Buffer.from([0xff, 0x0a]));
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'unsupported source objects');
  const { evidence } = await inspect(root, ['missing:1', 'nested/lines:2', 'nested:1', 'link:1', 'non-utf8:1', 'oversized:1', '../README.md:1', 'README.md:0']);
  assert.deepEqual(evidence.sources.map((item) => [item.validation, item.resolution, item.diagnostic]), [
    ['valid', 'missing', 'SOURCE_PATH_MISSING'], ['valid', 'missing', 'SOURCE_RANGE_MISSING'],
    ['unsupported', 'not-attempted', 'SOURCE_NOT_REGULAR_FILE'], ['unsupported', 'not-attempted', 'SOURCE_NOT_REGULAR_FILE'],
    ['unsupported', 'not-attempted', 'SOURCE_NOT_UTF8_TEXT'], ['unsupported', 'not-attempted', 'SOURCE_BLOB_TOO_LARGE'],
    ['malformed', 'not-attempted', 'SOURCE_REFERENCE_MALFORMED'], ['malformed', 'not-attempted', 'SOURCE_REFERENCE_MALFORMED'],
  ]);
  assert(evidence.sources.every((item) => item.binding === 'unknown' && item.freshness === 'unknown'));
  const absentCommit = await inspect(root, ['README.md:1'], { commit: 'a'.repeat(40) });
  assert.equal(absentCommit.evidence.sources[0].diagnostic, 'SOURCE_COMMIT_UNAVAILABLE');
  assert.equal(absentCommit.evidence.sources[0].resolution, 'unavailable');
});

test('unavailable Git objects cannot trigger transport and a different resolved SHA cannot substitute for the pin', async () => {
  const subject = { repository: 'example/synthetic', commit: 'a'.repeat(40) };
  let calls = 0;
  const [source] = await readSourceReferences('/synthetic', subject, [parseSourceLocator('README.md:1')], { run: async (command, args, { env }) => {
    calls++;
    assert.equal(command, 'git');
    assert.equal(env.GIT_NO_LAZY_FETCH, '1');
    assert.equal(env.GIT_ALLOW_PROTOCOL, '');
    assert.equal(env.GIT_OPTIONAL_LOCKS, '0');
    assert(args.includes('--no-replace-objects'));
    assert(args.includes(`${subject.commit}^{commit}`));
    return { ok: true, stdout: `${'b'.repeat(40)}\n` };
  } });
  assert.equal(calls, 1);
  assert.equal(source.binding, 'mismatched');
  assert.equal(source.resolution, 'unavailable');
  assert.equal(source.observed, null);
});

test('head drift preserves collected source identity without upgrading currency', async (t) => {
  const root = await repository(t);
  const old = git(root, 'rev-parse', 'HEAD');
  const { evidence } = await inspect(root, ['README.md:1'], { readHead: async () => 'a'.repeat(40) });
  assert.equal(evidence.target.state, 'changed');
  assert.equal(evidence.subject.commit, old);
  assert.equal(evidence.sources[0].freshness, 'stale');
  const unavailable = await inspect(root, ['README.md:1'], { readHead: async () => null });
  assert.equal(unavailable.evidence.sources[0].freshness, 'unknown');
});

test('existing inspect entry point provides evidence JSON and escapes source paths in terminal output', async (t) => {
  const path = 'src/line\u001b.txt';
  const root = await repository(t, { [path]: 'not-for-terminal\n' });
  const args = ['scripts/inspect.mjs', root, '--offline', '--source', `${path}:1`];
  const run = (...argv) => execFileSync(process.execPath, [...args, ...argv], { encoding: 'utf8', timeout: 5000, stdio: 'pipe' });
  const report = JSON.parse(run('--json'));
  assert.equal(report.evidence.sources[0].reference.path, path);
  assert.equal(report.evidence.sources[0].resolution, 'resolved');
  assert(!JSON.stringify(report).includes('not-for-terminal'));
  const human = run();
  assert(human.includes('src/line\\u{1b}.txt:1-1'));
  assert(!human.includes('\u001b'));
  assert.throws(() => run('--commit', 'HEAD'), (error) => error.status === 2);
  assert.throws(() => run('--commit', `${'a'.repeat(39)}\n`), (error) => error.status === 2);
});
