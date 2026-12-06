import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { prepareAssessment } from '../src/evaluation/assessment-context.mjs';
import { readCandidate, renderAssessment, renderOpening } from '../src/evaluation/assessment-report.mjs';
import { evaluateChanges } from '../src/evaluation/compare.mjs';
import { git, preservationSnapshot, repository, write } from './helpers.mjs';

const json = (value) => Buffer.from(JSON.stringify(value));
const hash = (value) => createHash('sha256').update(value).digest('hex');
const cli = (...args) => promisify(execFile)(process.execPath, ['scripts/assess-changes.mjs', ...args], { timeout: 5000 });

async function example(t) {
  const common = '1\r\n2\n3\n4\n5\n';
  const ending = '\n7\n8\n9\n10\n11'; // no final LF
  const root = await repository(t, { 'source.txt': common + 'old' + ending, 'deleted.txt': 'before only' });
  const base = git(root, 'rev-parse', 'HEAD');
  await write(root, 'source.txt', common + 'new' + ending);
  await write(root, 'routine.md', 'New heading\r\nwithout final LF');
  await write(root, 'large.txt', 'x'.repeat(32 * 1024 + 1));
  await write(root, 'binary', Buffer.from([0xff, 0]));
  await symlink('large.txt', join(root, 'link'));
  git(root, 'rm', 'deleted.txt');
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'frozen sample');
  const head = git(root, 'rev-parse', 'HEAD');
  const intent = Buffer.from('Observe source.\n\nPreserve controls.');
  const changedPaths = ['binary', 'deleted.txt', 'large.txt', 'link', 'routine.md', 'source.txt'];
  const fixture = { version: 1, id: 'synthetic', referenceVersion: 1, repository: 'example/synthetic',
    intent: { title: 'Source observation', bodySha256: hash(intent), privateNote: 'withheld marker' },
    comparisons: { 'pr-15': { base, head, pr: 15, changedPaths }, 'cumulative': { notes: 'withheld marker' } } };
  const observations = { head, records: [] };
  return { root, fixture, observations, base, head, intent,
    prepare: () => prepareAssessment(root, json(fixture), intent, observations) };
}

test('exports pinned before/after bytes with explicit omissions and no private working-tree data', async (t) => {
  const { root, base, head, prepare, observations, fixture } = await example(t);
  await write(root, 'source.txt', 'withheld marker');
  await write(root, 'unrelated-private-notes', 'withheld marker');
  git(root, 'commit', '--allow-empty', '-m', 'checkout moved past assessed head');
  const before = await preservationSnapshot(root);
  const p = await prepare();
  assert.deepEqual(await prepare(), p);
  assert.equal(p.base, base);
  assert.equal(p.head, head);
  assert.equal(JSON.stringify(p).includes('withheld marker'), false);
  const files = Object.fromEntries(p.files.map((f) => [f.path, f]));
  for (const [side, value, commit] of [['before', 'old', base], ['after', 'new', head]]) {
    assert.deepEqual(files['source.txt'][side], { mode: '100644', blob: git(root, 'rev-parse', commit + ':source.txt'),
      state: 'included', lineCount: 11, startLine: 3, endLine: 9, text: '3\n4\n5\n' + value + '\n7\n8\n9\n',
      omittedUnchangedLines: [[1, 2], [10, 11]] });
  }
  assert.equal(files['routine.md'].after.text, 'New heading\r\nwithout final LF');
  assert.deepEqual(files['routine.md'].before, { state: 'absent' });
  assert.equal(files['deleted.txt'].before.text, 'before only');
  assert.deepEqual(files['deleted.txt'].after, { state: 'absent' });
  assert.equal(files.link.after.reason, 'non-regular-file');
  assert.equal(files.binary.after.reason, 'SOURCE_NOT_UTF8_TEXT');
  assert.equal(files['large.txt'].after.reason, 'SOURCE_BLOB_TOO_LARGE');
  assert.deepEqual(await preservationSnapshot(root), before);
  observations.head = base;
  await assert.rejects(prepare(), /observation head/);
  observations.head = head;
  await assert.rejects(prepareAssessment(root, json(fixture), Buffer.from('locally edited goal'), observations, 'wrong-digest'), /frozen baseline/);
  fixture.comparisons['pr-15'].changedPaths.pop();
  await assert.rejects(prepare(), /path inventory/);
});

test('rejects unsupported citations and false coverage, keeps relevance and unreported work open', async (t) => {
  const e = await example(t);
  const p = await e.prepare();
  const source = { commit: e.head, path: 'routine.md', startLine: 1, endLine: 1 };
  const c = { version: 1, comparison: 'pr-15', caseSha256: p.caseSha256, head: p.head, contextSha256: p.contextSha256,
    changes: [{ id: 'claim', kind: 'contract', title: 'Execution changed', consequence: 'The program might run faster.',
      sources: [source], intentLines: [1], intentRelation: 'Potentially affects the request.', uncertainty: 'Timing is unmeasured.',
      question: null }], coverage: [{ path: 'routine.md', state: 'assessed', note: 'Routine heading.' }] };
  const read = (overrides) => readCandidate(json({ ...c, ...overrides }), p);
  const report = renderAssessment(p, read({}));
  assert.match(report, /Whether it supports the proposed consequence remains open/);
  assert.match(report, /source\.txt — unreported/);
  assert.match(report, /after omitted \(SOURCE_BLOB_TOO_LARGE\)/);
  assert.match(report, /routine\.md\?plain=1#L1/);
  assert.match(report, /cropped unchanged context on 1 path and omitted 3 entire file versions/);
  // A real but irrelevant heading is resolvable. Only an independent reviewer can judge the claim.
  const draft = { version: 1, caseSha256: p.caseSha256, comparison: 'pr-15', status: 'draft', changes: [], coverage: [] };
  const independent = await evaluateChanges(e.root, 'pr-15', { caseBytes: json(e.fixture), intentBytes: e.intent,
    candidateBytes: json(c), referenceBytes: json(draft) });
  const [scored] = independent.candidate.changes;
  assert.equal(scored.sources[0].state, 'verified');
  assert.equal(scored.sources[0].correspondence, 'unjudged');
  assert.equal(scored.sourceSupported, false);
  for (const overrides of [{ head: e.base }, { contextSha256: 'wrong' }, { comparison: 'cumulative' }]) {
    assert.throws(() => read(overrides), /different case, head or packet/);
  }
  for (const bad of [null, { ...source, path: '../secret' }, { ...source, path: 'invented' }, { ...source, startLine: '1' },
    { ...source, commit: e.base }, { ...source, path: 'large.txt' }, { ...source, path: 'source.txt' }, { ...source, endLine: 99 },
    { ...source, commit: 'f'.repeat(40) }, { ...source, url: 'made-up' }]) {
    assert.throws(() => read({ changes: [{ ...c.changes[0], sources: [bad] }] }), /Source citation/);
  }
  assert.throws(() => read({ coverage: [{ path: 'large.txt', state: 'assessed' }] }), /omitted source/);
  assert.throws(() => read({ changes: [{ ...c.changes[0], intentLines: [2] }] }), /intent citation/);
  assert.throws(() => read({ changes: [{ ...c.changes[0], title: 'Look at https://example.org' }] }), /candidate change/);
  assert.throws(() => readCandidate(Buffer.from([0xff]), p), /UTF-8 JSON/);
  assert.throws(() => read({ status: 'approved' }), /Unexpected candidate fields/);
  assert.throws(() => read({ changes: [{ ...c.changes[0], judgement: 'settled' }] }), /candidate change/);
  assert.throws(() => readCandidate(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), json(c)]), p), /UTF-8 JSON/);
  assert.throws(() => readCandidate(Buffer.alloc(32769), p), /32 KiB/);
});

test('accounts for every whole side excluded by the total source budget', async (t) => {
  const e = await example(t);
  const paths = ['a', 'b', 'c'];
  const base = e.head;
  for (const path of paths) {
    await write(e.root, path, path.repeat(32 * 1024));
  }
  git(e.root, 'add', '.');
  git(e.root, 'commit', '-m', 'exceeds packet budget');
  const head = git(e.root, 'rev-parse', 'HEAD');
  e.fixture.comparisons['pr-15'] = { pr: 15, base, head, changedPaths: paths };
  e.observations.head = head;
  const p = await e.prepare();
  assert.deepEqual(p.files.map((f) => [f.path, f.after.state, f.after.reason]), [
    ['a', 'included', undefined], ['b', 'included', undefined], ['c', 'omitted', 'packet-source-byte-limit'],
  ]);
  assert.ok(!JSON.stringify(p).includes('c'.repeat(100)));
});

test('the blind opening follows the assessor’s picks and first citations, including an empty selection', async (t) => {
  const e = await example(t);
  e.fixture.comparisons['pr-19'] = { ...e.fixture.comparisons['pr-15'], pr: 19 };
  const p = await prepareAssessment(e.root, json(e.fixture), e.intent, e.observations, hash(json(e.fixture)), 19);
  assert.equal(p.comparison, 'pr-19');
  const change = { id: 'other', kind: 'contract', title: 'Ranges', consequence: 'Ranges are inclusive.',
    intentRelation: 'Affects inspection.', intentLines: [1], uncertainty: 'Execution is unknown.', question: 'Is this needed?',
    sources: [{ commit: e.head, path: 'routine.md', startLine: 1, endLine: 1 }] };
  const chosen = { ...change, id: 'chosen', kind: 'behaviour', title: 'Check the change', consequence: 'The last line is different.',
    question: null, sources: [{ commit: e.head, path: 'source.txt', startLine: 6, endLine: 6 }, ...change.sources] };
  const draft = { version: 1, caseSha256: p.caseSha256, head: p.head, contextSha256: p.contextSha256, comparison: 'pr-19',
    changes: [change, chosen], coverage: [], opening: { introduction: 'Check a cited line.', leads: [{ id: 'chosen', linkLabel: 'See the last line' }] } };
  const read = (opening) => readCandidate(json({ ...draft, opening }), p, { opening: true });
  const screen = renderOpening(p, read(draft.opening));
  assert.ok(screen.startsWith('Check a cited line.\n\n*behaviour*'));
  assert.ok(screen.includes(`[See the last line](<https://github.com/example/synthetic/blob/${e.head}/source.txt#L6-L6>)`));
  assert.ok(screen.indexOf('Other findings') < screen.indexOf(change.consequence));
  assert.ok(screen.includes('Incomplete excerpts for large.txt.') && screen.includes('Assessment incomplete for source.txt.'));
  assert.ok(screen.includes('No CI or review records were supplied'));
  assert.match(renderOpening(p, read({ ...draft.opening, leads: [] })), /Wayline selected no change for a first inspection/);
  assert.throws(() => readCandidate(json(draft), p), /Unexpected candidate fields/);
  for (const leads of [[{ id: 'invented', linkLabel: 'Look here' }], [...draft.opening.leads, ...draft.opening.leads],
    [{ id: 'chosen', linkLabel: 'https://example.org' }]]) {
    assert.throws(() => read({ ...draft.opening, leads }), /Each lead/);
  }
});

test('a context link and each inspection link can answer different questions with different cited ranges', async (t) => {
  const e = await example(t);
  const snapshot = 'https://github.com/example/trials/blob/' + e.head + '/intent.md';
  const p = await prepareAssessment(e.root, json(e.fixture), e.intent, e.observations, hash(json(e.fixture)), 15, snapshot);
  const code = { commit: e.head, path: 'source.txt', startLine: 6, endLine: 6 };
  const old = { commit: e.base, path: 'deleted.txt', startLine: 1, endLine: 1 };
  const doc = { commit: e.head, path: 'routine.md', startLine: 1, endLine: 2 };
  const change = { id: 'example', kind: 'contract', title: 'Example', consequence: 'Readers can compare the output.',
    intentRelation: 'Makes the requested result visible.', intentLines: [1], uncertainty: 'Execution is unknown.', question: null,
    sources: [code, old, doc] };
  const decision = { ...change, id: 'decision', kind: 'behaviour', title: 'Decision', sources: [doc, code] };
  const draft = { version: 1, caseSha256: p.caseSha256, head: p.head, contextSha256: p.contextSha256, comparison: p.comparison,
    changes: [change, decision], coverage: [] };
  const context = { id: change.id, source: 3, linkLabel: 'See the example' };
  const lead = { id: decision.id, source: 2, linkLabel: 'See the decision' };
  const other = { id: change.id, source: 2, linkLabel: 'Read the previous output' };
  const opening = { version: 2, introduction: 'Readers can check a result.', context, links: [lead, other], leadCount: 1 };
  const read = (overrides = {}, packet = p) => readCandidate(json({ ...draft, opening: { ...opening, ...overrides } }), packet, { openingVersion: 2 });
  const screen = renderOpening(p, read());
  const blob = 'https://github.com/example/synthetic/blob/';
  assert.equal(screen.split('\n')[0], `Readers can check a result. [See the example](<${blob}${e.head}/routine.md?plain=1#L1-L2>)`);
  assert.ok(screen.split('\n')[2].endsWith(`[See the decision](<${blob}${e.head}/source.txt#L6-L6>)`));
  assert.ok(screen.split('<summary>Other findings</summary>')[1].includes(`[Read the previous output](<${blob}${e.base}/deleted.txt#L1-L1>)`));
  const goal = { startLine: 1, endLine: 3, linkLabel: 'Read the requested output' };
  assert.ok(renderOpening(p, read({ context: goal })).includes(`[Read the requested output](<${snapshot}?plain=1#L1-L3>)`));
  const grouped = { introduction: { text: opening.introduction, link: context }, context: 'Check the decision before relying on the output.' };
  const groupedScreen = renderOpening(p, read(grouped));
  assert.equal(groupedScreen, screen.replace('\n\n', '\n\n' + grouped.context + '\n\n'));
  for (const invalid of [{ ...grouped, context: undefined }, { ...grouped, context: 'https://example.org' },
    { ...grouped, introduction: { ...grouped.introduction, url: 'https://example.org' } },
    { ...grouped, introduction: { ...grouped.introduction, link: { ...context, source: 90 } } }]) {
    assert.throws(() => read(invalid), /Expected an introduction|Context must select/);
  }
  const unknown = renderOpening(p, read({ context: null, leadCount: 0 }));
  assert.match(unknown, /No source was cited for the expected behaviour/);
  assert.match(unknown, /Wayline selected no change for a first inspection/);
  for (const invalid of [undefined, { ...context, source: 4 }, { ...goal, startLine: 2 }, { ...goal, endLine: 4 },
    { ...goal, endLine: 0 }, { ...goal, url: 'https://example.org' }]) {
    assert.throws(() => read({ context: invalid }), /Context must select/);
  }
  assert.throws(() => read({ context: goal }, { ...p, intent: { text: p.intent.text } }), /Context must select/);
  for (const links of [[lead], [lead, lead], [other, { ...lead, id: 'invented' }], [other, { ...lead, source: 0 }],
    [other, { ...lead, source: '1' }], [other, { ...lead, linkLabel: 'https://example.org' }]]) {
    assert.throws(() => read({ links }), /distinct selection|link per change/);
  }
  assert.throws(() => read({ leadCount: 3 }), /at most two leads/);
});

test('CLI rejects a label or cumulative input and needs the fixed Git objects', async (t) => {
  const { root } = await example(t);
  await assert.rejects(cli('context', root, 'private-reference.json'), (e) => e.code === 2 && /Usage/.test(e.stderr) && !e.stdout);
  await assert.rejects(cli('cumulative', root), (e) => e.code === 2 && /Usage/.test(e.stderr));
  await assert.rejects(cli('context', root), (e) => e.code === 2 && /path inventory/.test(e.stderr) && !e.stdout);
  for (const args of [['--case', 'other', 'context', root], ['--case', 'cli-truncate-19', 'context', root, 'private-reference.json'],
    ['--case', 'cli-truncate-19', 'report', root, 'candidate.json']]) {
    await assert.rejects(cli(...args), (e) => e.code === 2 && /Usage/.test(e.stderr) && !e.stdout);
  }
});

test('replays the published blind candidate and report from the frozen endpoints', async (t) => {
  if (git('.', 'rev-parse', '--is-shallow-repository') === 'true') {
    return t.skip('The published example requires the two historical Git commits.');
  }
  const dir = 'docs/evaluation/wayline-14/pr-15';
  const { stdout } = await cli('report', '.', join(dir, 'candidate.json'));
  assert.equal(stdout, await readFile(join(dir, 'report.md'), 'utf8'));
});
