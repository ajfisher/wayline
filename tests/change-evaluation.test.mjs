import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile, truncate } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { evaluateChanges } from '../src/evaluation/compare.mjs';
import { readChangedPaths } from '../src/evaluation/sources.mjs';
import { git, preservationSnapshot, repository, write } from './helpers.mjs';

const run = promisify(execFile);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const pinnedCase = 'docs/evaluation/wayline-14';
const version = 1;

async function syntheticCase(t) {
  const root = await repository(t, {
    'removed.txt': 'old behaviour\n', 'src/main.txt': 'old value\nsecond line\n',
  });
  const base = git(root, 'rev-parse', 'HEAD');
  await write(root, 'src/main.txt', 'private-fixture-marker\nnew behaviour\n');
  git(root, 'rm', 'removed.txt');
  await write(root, 'notes.md', 'new note\n');
  await write(root, 'unreported.txt', 'new file\n');
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'synthetic endpoint');
  const head = git(root, 'rev-parse', 'HEAD');
  const intentBytes = Buffer.from('Synthetic intent.\n\nPreserve the interface.\n');
  const changedPaths = ['notes.md', 'removed.txt', 'src/main.txt', 'unreported.txt'];
  const fixture = {
    version, id: 'synthetic-case', repository: 'example/synthetic', referenceVersion: 1,
    intent: { bodySha256: hash(intentBytes) }, comparisons: { single: { base, head, changedPaths } },
  };
  const caseBytes = json(fixture);
  const common = { version, comparison: 'single', caseSha256: hash(caseBytes) };
  const reference = { ...common, status: 'synthetic', reviewer: 'Synthetic fixture', changes: [], coverage: [] };
  const candidate = { ...common, changes: [], coverage: [] };
  const inputs = (verdicts, complete = true) => {
    const referenceBytes = json(reference);
    const candidateBytes = json(candidate);
    const adjudicationBytes = verdicts
      ? json({ version, reviewer: 'Synthetic fixture', complete, referenceSha256: hash(referenceBytes),
          candidateSha256: hash(candidateBytes), verdicts })
      : undefined;
    return { caseBytes, intentBytes, referenceBytes, candidateBytes, adjudicationBytes };
  };
  const range = (path = 'src/main.txt', commit = head, startLine = 1, endLine = startLine) => ({ commit, path, startLine, endLine });
  const label = (id, kind, sources = [range()], judgement = 'settled') =>
    ({ id, kind, consequence: `Synthetic reference for ${id}.`, sources, judgement, intentLines: [1, 3] });
  const claim = (id, kind, sources = []) => ({ id, kind, consequence: `Different wording for ${id}.`, sources });
  return { root, base, head, fixture, reference, candidate, inputs, range, label, claim };
}

test('binds the frozen #14 intent and empty worksheet to the ordered comparison manifest', async () => {
  const [caseBytes, intentBytes, worksheet] = await Promise.all(['case.json', 'intent.md', 'reference.template.json']
    .map((path) => readFile(join(pinnedCase, path))));
  const fixture = JSON.parse(caseBytes);
  const draft = JSON.parse(worksheet);
  const { comparisons, stack, merge } = fixture;
  assert.deepEqual(stack, ['pr-15', 'pr-16']);
  assert.equal(hash(intentBytes), fixture.intent.bodySha256);
  assert.equal(draft.caseSha256, hash(caseBytes));
  assert.equal(draft.status, 'draft');
  assert.equal(draft.noMaterialChanges, false);
  assert.deepEqual(draft.changes, []);
  assert.deepEqual(draft.coverage, []);
  assert.deepEqual(Object.keys(comparisons), ['pr-15', 'pr-16', 'cumulative']);
  assert.equal(comparisons['pr-16'].base, comparisons['pr-15'].head);
  assert.equal(comparisons.cumulative.base, comparisons['pr-15'].base);
  assert.equal(comparisons.cumulative.head, comparisons['pr-16'].head);
  assert.deepEqual(merge.parents, [comparisons.cumulative.base, comparisons.cumulative.head]);
});

test('replays the #14 PR inventories and cumulative merge from local Git history', async (t) => {
  if (git('.', 'rev-parse', '--is-shallow-repository') === 'true') {
    t.skip('The frozen commits need full history. CI uses a shallow checkout.');
    return;
  }
  const { comparisons, merge } = JSON.parse(await readFile(join(pinnedCase, 'case.json')));
  for (const { base, head, changedPaths } of Object.values(comparisons)) {
    assert.deepEqual(await readChangedPaths('.', base, head), changedPaths);
  }
  assert.equal(git('.', 'show', '-s', '--format=%P', comparisons['pr-15'].head), comparisons['pr-15'].base);
  assert.equal(git('.', 'show', '-s', '--format=%P', comparisons['pr-16'].head), comparisons['pr-16'].base);
  assert.equal(git('.', 'show', '-s', '--format=%P', merge.commit), merge.parents.join(' '));
  assert.equal(git('.', 'show', '-s', '--format=%T', merge.commit), merge.tree);
  assert.equal(git('.', 'show', '-s', '--format=%T', comparisons.cumulative.head), merge.tree);
});

test('scores distinct material labels, reviewed inventions, correspondence and declared coverage independently', async (t) => {
  const { root, base, reference, candidate, inputs, range, label, claim } = await syntheticCase(t);
  reference.changes = [
    label('r-delete', 'behaviour', [range('removed.txt', base)]),
    label('r-identified', 'contract'), label('r-miss', 'authority'), label('r-possible', 'operation'),
    label('r-dispute', 'assumption', [range()], 'disputed'), label('r-routine', 'routine'), label('r-unknown', 'unclassified'),
    label('r-bad-anchor', 'invariant', [range('missing.txt')]),
  ];
  reference.coverage = [{ path: 'notes.md', state: 'unclassified', note: 'Classification disputed.' }];
  candidate.changes = [
    claim('delete', 'behaviour', [range('removed.txt', base)]),
    claim('duplicate', 'behaviour', [range('removed.txt', base)]),
    claim('wrong-category', 'invariant', [range('README.md', base)]),
    claim('false', 'authority', [range('invented.txt'), range('src/main.txt', base, 10), range('src/main.txt', 'f'.repeat(40)),
      range('../outside'), { ...range(), repository: 'other/repo' }]),
    claim('routine', 'routine'), claim('new', 'operation', [range()]), claim('possible', 'operation', [range()]),
  ];
  candidate.coverage = [
    { path: 'src/main.txt', state: 'assessed' },
    { path: 'notes.md', state: 'unclassified', note: 'Only the first paragraph was supplied.' },
    { path: 'unreported.txt', state: 'omitted', note: 'Outside excerpt.' },
  ];
  const values = inputs([
    { claim: 'delete', outcome: 'matched', label: 'r-delete', evidence: [{ source: 1, outcome: 'supports' }] },
    { claim: 'duplicate', outcome: 'matched', label: 'r-delete' },
    { claim: 'wrong-category', outcome: 'matched', label: 'r-identified', evidence: [{ source: 1, outcome: 'irrelevant' }] },
    { claim: 'false', outcome: 'invented', note: 'The asserted new restriction does not exist.' },
    { claim: 'routine', outcome: 'routine', label: 'r-routine', note: 'Formatting only.' },
    { claim: 'new', outcome: 'valid-unlabelled', note: 'Genuine change the reference missed.' },
    { claim: 'possible', outcome: 'uncertain', possibleLabels: ['r-possible'], note: 'Compound claim.' },
  ]);
  await write(root, 'src/main.txt', 'dirty content must not be used\n');
  const before = await preservationSnapshot(root);
  const report = await evaluateChanges(root, 'single', values);
  assert.equal(report.adjudication, 'complete');
  assert.deepEqual(report.reference.material, { total: 5, matched: 2, missed: 1, pending: 1, unverified: 1, sourceSupported: 1 });
  assert.deepEqual(report.reference.changes.map(({ id, state }) => [id, state]), [
    ['r-delete', 'matched'], ['r-identified', 'matched'], ['r-miss', 'missed'], ['r-possible', 'pending'],
    ['r-dispute', 'disputed'], ['r-routine', 'routine'], ['r-unknown', 'unclassified'], ['r-bad-anchor', 'reference-unverified'],
  ]);
  assert.deepEqual(report.reference.changes[0].matchedBy, ['delete', 'duplicate']);
  assert.equal(report.candidate.totalClaims, 7);
  assert.deepEqual(report.candidate.outcomes, { 'matched': 3, 'invented': 1, 'routine': 1, 'valid-unlabelled': 1, 'uncertain': 1, 'pending': 0 });
  const [, , wrongCategory, invented] = report.candidate.changes;
  assert.equal(wrongCategory.categoryDisagreement, true);
  assert.equal(wrongCategory.sources[0].state, 'verified');
  assert.equal(wrongCategory.sources[0].correspondence, 'irrelevant');
  assert.equal(wrongCategory.sourceSupported, false);
  assert(invented.sources.every(({ state }) => state === 'unsupported'));
  assert.deepEqual(invented.sources.map(({ diagnostic }) => diagnostic), [
    'SOURCE_PATH_MISSING', 'SOURCE_RANGE_MISSING', 'source-outside-comparison', 'malformed-source-reference', 'malformed-source-reference',
  ]);
  assert.deepEqual(report.candidate.sourceIssues, { noSource: 1, unsupported: 1, unavailable: 0, unjudged: 3, irrelevantOrContradicting: 1 });
  assert.equal(report.candidate.coverage.totalPaths, 4);
  assert.deepEqual(report.candidate.coverage.counts, { assessed: 1, unclassified: 1, omitted: 1, unreported: 1 });
  assert.equal(report.candidate.coverage.paths.find(({ path }) => path === 'removed.txt').state, 'unreported');
  assert(!JSON.stringify(report).includes('private-fixture-marker'));
  assert.deepEqual(await evaluateChanges(root, 'single', values), report);
  assert.deepEqual(await preservationSnapshot(root), before);
});

test('keeps draft, partial and empty evaluations from implying adjudicated misses or inventions', async (t) => {
  const { root, reference, candidate, inputs, range, label, claim } = await syntheticCase(t);
  reference.status = 'draft';
  reference.changes = [label('r1', 'behaviour'), label('r2', 'invariant')];
  candidate.changes = [claim('c1', 'behaviour', [range()]), claim('c2', 'invariant')];
  const draft = await evaluateChanges(root, 'single', inputs());
  assert.equal(draft.reference.material, null);
  assert.equal(draft.adjudication, 'not-supplied');
  assert.equal(draft.candidate.outcomes.pending, 2);
  reference.status = 'synthetic';
  const partial = await evaluateChanges(root, 'single', inputs([
    { claim: 'c1', outcome: 'matched', label: 'r1', evidence: [{ source: 1, outcome: 'supports' }] },
  ], false));
  assert.equal(partial.adjudication, 'partial');
  assert.deepEqual(partial.reference.material, { total: 2, matched: 1, missed: 0, pending: 1, unverified: 0, sourceSupported: 1 });
  assert.equal(partial.candidate.outcomes.invented, 0);
  assert.equal(partial.candidate.outcomes.pending, 1);
  const unscoped = await evaluateChanges(root, 'single', inputs([
    { claim: 'c1', outcome: 'matched', label: 'r1' },
    { claim: 'c2', outcome: 'uncertain', note: 'Unscoped ambiguity.' },
  ]));
  assert.equal(unscoped.reference.material.pending, 1);
  assert.equal(unscoped.reference.material.missed, 0);
  reference.changes.push(label('r3', 'assumption'));
  const compound = await evaluateChanges(root, 'single', inputs([
    { claim: 'c1', outcome: 'matched', label: 'r1' },
    { claim: 'c2', outcome: 'uncertain', possibleLabels: ['r2', 'r3'], note: 'May refer to either consequence.' },
  ]));
  assert.equal(compound.reference.material.pending, 2);
  assert.equal(compound.reference.material.missed, 0);
  reference.changes = [];
  candidate.changes = [];
  const empty = await evaluateChanges(root, 'single', inputs([]));
  assert.equal(empty.reference.material.total, 0);
  assert.equal(empty.candidate.totalClaims, 0);
});

test('approval distinguishes an empty worksheet, a bounded pass and an explicit no-material judgement', async (t) => {
  const { root, reference, inputs, label } = await syntheticCase(t);
  reference.status = 'approved';
  await assert.rejects(evaluateChanges(root, 'single', inputs()), /approved reference needs labels, declared coverage or noMaterialChanges/);
  reference.noMaterialChanges = 'true';
  await assert.rejects(evaluateChanges(root, 'single', inputs()), /noMaterialChanges must be a boolean/);

  reference.noMaterialChanges = false;
  reference.coverage = [{ path: 'notes.md', state: 'assessed' }, { path: 'removed.txt', state: 'omitted', note: 'Time limit.' }];
  const bounded = await evaluateChanges(root, 'single', inputs([]));
  assert.equal(bounded.reference.status, 'approved');
  assert.equal(bounded.reference.material, null);
  assert.equal(bounded.reference.noMaterialChangesAcknowledged, false);
  assert.deepEqual(bounded.reference.coverage.counts, { assessed: 1, unclassified: 0, omitted: 1, unreported: 2 });

  reference.noMaterialChanges = true;
  await assert.rejects(evaluateChanges(root, 'single', inputs()), /conflicts with material or unresolved labels or declared coverage gaps/);
  reference.coverage = [];
  const deliberate = await evaluateChanges(root, 'single', inputs([]));
  assert.equal(deliberate.reference.noMaterialChangesAcknowledged, true);
  assert.deepEqual(deliberate.reference.material, { total: 0, matched: 0, missed: 0, pending: 0, unverified: 0, sourceSupported: 0 });
  assert.equal(deliberate.reference.coverage.counts.unreported, 4);

  reference.changes = [label('r1', 'behaviour', undefined, 'disputed')];
  await assert.rejects(evaluateChanges(root, 'single', inputs()), /conflicts with material or unresolved labels or declared coverage gaps/);
  reference.noMaterialChanges = false;
  const disputed = await evaluateChanges(root, 'single', inputs());
  assert.equal(disputed.reference.changes[0].state, 'disputed');
  assert.equal(disputed.reference.material, null);

  reference.changes = [label('r1', 'behaviour')];
  const labelled = await evaluateChanges(root, 'single', inputs([]));
  assert.equal(labelled.reference.material.total, 1);
  assert.equal(labelled.reference.material.missed, 1);
  assert.equal(labelled.reference.coverage.counts.unreported, 4);
});

test('rejects altered revisions, scope mismatches, incomplete final verdicts and changed inventory', async (t) => {
  const { root, fixture, reference, candidate, inputs, label, claim } = await syntheticCase(t);
  reference.changes = [label('r1', 'behaviour')];
  candidate.changes = [claim('c1', 'behaviour')];
  const correct = inputs([{ claim: 'c1', outcome: 'matched', label: 'r1' }]);
  await assert.rejects(evaluateChanges(root, 'single', { ...correct, referenceBytes: Buffer.concat([correct.referenceBytes, Buffer.from('\n')]) }),
    /exact scoring reference and candidate/);
  await assert.rejects(evaluateChanges(root, 'single', { ...correct, candidateBytes: Buffer.concat([correct.candidateBytes, Buffer.from('\n')]) }),
    /exact scoring reference and candidate/);
  await assert.rejects(evaluateChanges(root, 'single', { ...correct, intentBytes: Buffer.from('edited goal') }), /intent snapshot/);
  await assert.rejects(evaluateChanges(root, 'single', { ...correct, candidateBytes: json({ ...candidate, comparison: 'cumulative' }) }),
    /exact case and comparison/);
  await assert.rejects(evaluateChanges(root, 'single', inputs([])), /verdict for every candidate change/);
  await assert.rejects(evaluateChanges(root, 'single', inputs([{ claim: 'c1', outcome: 'matched', label: 'unknown' }])), /adjudication verdicts/);
  fixture.comparisons.single.changedPaths.pop();
  const caseBytes = json(fixture);
  await assert.rejects(evaluateChanges(root, 'single', { ...inputs(), caseBytes,
    referenceBytes: json({ ...reference, caseSha256: hash(caseBytes) }),
    candidateBytes: json({ ...candidate, caseSha256: hash(caseBytes) }),
  }), /Changed paths differ/);
});

test('offline entry point prints JSON, validates files and leaves an absent frozen commit unavailable', async (t) => {
  const { root, fixture, reference, candidate, inputs } = await syntheticCase(t);
  const values = inputs([]);
  await write(root, 'eval/case.json', values.caseBytes);
  await write(root, 'eval/intent.md', values.intentBytes);
  await write(root, 'eval/reference.json', values.referenceBytes);
  await write(root, 'eval/candidate.json', values.candidateBytes);
  await write(root, 'eval/adjudication.json', values.adjudicationBytes);
  const args = ['scripts/evaluate-changes.mjs', root, join(root, 'eval/case.json'), 'single',
    join(root, 'eval/reference.json'), join(root, 'eval/candidate.json'), join(root, 'eval/adjudication.json')];
  const result = await run(process.execPath, args, { timeout: 5000 });
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), await evaluateChanges(root, 'single', values));
  fixture.comparisons.single.head = 'a'.repeat(40);
  const caseBytes = json(fixture);
  await assert.rejects(evaluateChanges(root, 'single', { ...values, adjudicationBytes: undefined, caseBytes,
    referenceBytes: json({ ...reference, caseSha256: hash(caseBytes) }),
    candidateBytes: json({ ...candidate, caseSha256: hash(caseBytes) }),
  }), /Frozen commit unavailable/);
  await truncate(join(root, 'eval/candidate.json'), 1024 * 1024 + 1);
  await assert.rejects(run(process.execPath, args, { timeout: 5000 }), (error) => error.code === 2
    && /at most 1 MiB/.test(error.stderr) && error.stdout === '');
});
