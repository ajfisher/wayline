import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { parseSourceLocator, readSourceReferences } from '../src/source-evidence.mjs';
import { runReadCommand } from '../src/process.mjs';
import { accessible, fixtureGit, git, preservationSnapshot, repository, write } from './helpers.mjs';

const blobLimit = 1024 * 1024;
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
  const root = await repository(t, { 'nested/lines': 'one\n', 'binary': 'before\0after\n' });
  await symlink('nested/lines', join(root, 'link'));
  await writeFile(join(root, 'non-utf8'), Buffer.from([0xff, 0x0a]));
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'unsupported source objects');
  const { evidence } = await inspect(root, ['missing:1', 'nested/lines:2', 'nested:1', 'link:1', 'non-utf8:1', 'binary:1', '../README.md:1', 'README.md:0']);
  assert.deepEqual(evidence.sources.map((item) => [item.validation, item.resolution, item.diagnostic]), [
    ['valid', 'missing', 'SOURCE_PATH_MISSING'], ['valid', 'missing', 'SOURCE_RANGE_MISSING'],
    ['unsupported', 'not-attempted', 'SOURCE_NOT_REGULAR_FILE'], ['unsupported', 'not-attempted', 'SOURCE_NOT_REGULAR_FILE'],
    ['unsupported', 'not-attempted', 'SOURCE_NOT_UTF8_TEXT'], ['unsupported', 'not-attempted', 'SOURCE_NOT_UTF8_TEXT'],
    ['malformed', 'not-attempted', 'SOURCE_REFERENCE_MALFORMED'], ['malformed', 'not-attempted', 'SOURCE_REFERENCE_MALFORMED'],
  ]);
  assert(evidence.sources.every((item) => item.binding === 'unknown' && item.freshness === 'unknown'));
  const absentCommit = await inspect(root, ['README.md:1'], { commit: 'a'.repeat(40) });
  assert.equal(absentCommit.evidence.sources[0].diagnostic, 'SOURCE_COMMIT_UNAVAILABLE');
  assert.equal(absentCommit.evidence.sources[0].resolution, 'unavailable');
});

test('committed source blob ceiling is inclusive and oversized contents are never requested', async (t) => {
  // Newline-heavy text also exercises the worst case for the old split-based count.
  const root = await repository(t, { 'under.txt': '\n'.repeat(blobLimit - 1), 'at.txt': '\n'.repeat(blobLimit),
    'over.txt': '\n'.repeat(blobLimit + 1) });
  const oversizedBlob = git(root, 'rev-parse', 'HEAD:over.txt');
  const reads = [];
  const atLimit = `at.txt:${blobLimit}`;
  const report = await inspect(root, [`under.txt:${blobLimit - 1}`, atLimit, `at.txt:${blobLimit + 1}`, 'over.txt:1',
    ...Array(4).fill(atLimit)], {
    readSources: (root, subject, locators) => readSourceReferences(root, subject, locators, { run: (command, args, options) => {
      if (options.rawOutput) {
        assert(!args.includes(oversizedBlob), 'must reject before requesting blob bytes');
        reads.push(args.at(-1));
      }
      return runReadCommand(command, args, options);
    } }),
  });
  const [under, at, beyond, over, ...repeated] = report.evidence.sources;
  assert.equal(reads.length, 7);
  for (const item of repeated) {
    assert.deepEqual(item, at);
  }
  assert.deepEqual([under.resolution, under.observed.lineCount, at.resolution, at.observed.lineCount],
    ['resolved', blobLimit - 1, 'resolved', blobLimit]);
  assert.equal(beyond.diagnostic, 'SOURCE_RANGE_MISSING');
  assert.equal(beyond.resolution, 'missing');
  assert.deepEqual(JSON.parse(JSON.stringify(over)), {
    type: 'source', reference: { subject: at.reference.subject, path: 'over.txt', startLine: 1, endLine: 1 }, observed: null,
    validation: 'unsupported', resolution: 'not-attempted', binding: 'unknown', freshness: 'unknown',
    execution: 'not-applicable', provenance: 'unverified', correspondence: 'unknown', diagnostic: 'SOURCE_BLOB_TOO_LARGE',
    blobSize: { bytes: blobLimit + 1, limitBytes: blobLimit },
  });
  assert(renderReport(report).includes('over.txt:1-1 | unsupported/not-attempted/unknown/unknown | provenance unverified'
    + ' | SOURCE_BLOB_TOO_LARGE (observed 1048577 bytes; limit 1048576 bytes)'));
});

test('moderately large committed sources resolve the 3FC-shaped ranges without exporting content', async (t) => {
  const cases = [['repository.ts', 282_308, 3513, 3592], ['repository.test.ts', 328_350, 505, 685]];
  const root = await repository(t, Object.fromEntries(cases.map(([path, bytes, , end]) => {
    const prefix = 'synthetic fixture content\n'.repeat(end - 1);
    return [path, prefix + 'x'.repeat(bytes - prefix.length)];
  })));
  const before = await preservationSnapshot(root);
  const { evidence } = await inspect(root, cases.map(([path, , start, end]) => `${path}:${start}-${end}`));
  for (const [i, [path, bytes, start, end]] of cases.entries()) {
    const item = evidence.sources[i];
    assert.equal(Number(git(root, 'cat-file', '-s', `HEAD:${path}`)), bytes);
    assert.deepEqual([item.reference.startLine, item.reference.endLine, item.observed.lineCount], [start, end, end]);
    assert.equal(item.observed.blob, git(root, 'rev-parse', `HEAD:${path}`));
    assert.deepEqual([item.resolution, item.binding, item.provenance, item.freshness], ['resolved', 'matched', 'verified', 'current']);
  }
  assert(!JSON.stringify(evidence).includes('synthetic fixture content'));
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('an altered blob of the expected byte length fails identity verification', async (t) => {
  const root = await repository(t, { 'tracked.txt': 'first\n' });
  const subject = { repository: 'example/synthetic', commit: git(root, 'rev-parse', 'HEAD') };
  const [item] = await readSourceReferences(root, subject, [parseSourceLocator('tracked.txt:1')], { run: (command, args, options) => options.rawOutput
    ? { ok: true, stdout: Buffer.from('other\n') }
    : runReadCommand(command, args, options) });
  assert.deepEqual([item.diagnostic, item.resolution, item.binding, item.provenance, item.observed],
    ['SOURCE_BLOB_MISMATCHED', 'unavailable', 'mismatched', 'unverified', null]);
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
