import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewOverview } from '../src/review-overview.mjs';
import { groupReviewPaths } from '../src/review-footprint.mjs';
import { categoryFor } from '../src/change-purpose.mjs';
import { renderReviewHtml } from '../src/html-report.mjs';
import { renderReport } from '../src/inspect.mjs';

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const subject = { repository: 'example/repository', commit: head };
const actor = { id: 123, login: 'synthetic-reviewer', type: 'Bot' };
const clean = { id: '32', mechanism: 'codex-receipt', commit: head, actor, completion: 'completed',
  findingDisposition: 'reported-clean', provenance: 'verified', freshness: 'current',
  link: 'https://github.com/example/repository/pull/12#issuecomment-32' };
const file = (path, additions, deletions = 0, status = 'M') => ({ path, status, category: categoryFor(path), roles: [],
  lines: { additions, deletions: additions === null ? null : deletions, reason: additions === null ? 'git-binary' : null } });
const check = (id, execution = 'success') => ({ type: 'check', reference: { subject, name: `check-${id}`, checkRunId: id },
  observed: { status: 'completed', conclusion: execution, producer: {}, workflow: null }, execution, binding: 'matched', freshness: 'current' });

function report(files = []) {
  return { inspection: { repository: null, github: { state: 'accessible' }, inventory: [], intentPointers: [], diagnostics: [], limitations: [] },
    evidence: { subject, target: { kind: 'github-pull-request', number: 12, state: 'stable', initial: { base, head }, current: { base, head } },
      sources: [], checks: { state: 'complete', refresh: 'stable', observations: [check(1), check(2)], diagnostics: [] },
      reviews: { state: 'complete', refresh: 'stable', observations: [clean], threads: [], diagnostics: [], changes: [],
        footprint: groupReviewPaths({ state: 'complete', reason: null, base, mergeBase: base, head, pathCount: files.length,
          reportedPathCount: files.length, gaps: [], paths: files }, [], [], []) } } };
}

test('the overview bounds volume-based starting files and keeps small controls and unknown sizes discoverable', () => {
  const input = report([file('src/b.mjs', 100), file('src/a.mjs', 100), file('tests/large.test.mjs', 200),
    file('docs/guide.md', 20), file('docs/decisions/small.md', 1), file('src/unknown.mjs', null)]);
  const before = JSON.stringify(input);
  const overview = reviewOverview(input.evidence);
  assert.deepEqual(overview.largest.map(({ path }) => path), ['tests/large.test.mjs', 'src/a.mjs', 'src/b.mjs', 'docs/guide.md']);
  assert.deepEqual(overview.controls.map(({ path }) => path), ['docs/decisions/small.md']);
  assert.equal(overview.files.length, 6);
  assert(overview.gaps.some((gap) => gap.includes('1 listed file')));
  assert.equal(overview.categories.find(({ id }) => id === 'source').unknownLineFiles, 1);
  const terminal = renderReport(input);
  const html = renderReviewHtml(input);
  assert(terminal.includes('Policy and configuration touchpoints'));
  assert(terminal.includes('of measured additions'));
  assert(html.includes('1 without line counts'));
  assert(html.indexOf('Where changes are') < html.indexOf('Detailed evidence, comparison and review history'));
  assert(html.includes('src/unknown.mjs'));
  assert(html.includes('Requested file ranges'));
  assert(!/<details[^>]*\bopen\b/.test(html));
  assert(!/<script|<link[^>]*stylesheet|<img/i.test(html));
  assert.equal(JSON.stringify(input), before);
});

test('the overview preserves failing CI, cancellations, historical findings and collection gaps beside a clean receipt', () => {
  const input = report([file('src/a.mjs', 10)]);
  input.evidence.checks.observations = [check(1), check(2, 'failure'), { ...check(3, 'unknown'), observed: { ...check(3).observed, conclusion: 'cancelled' } }];
  input.evidence.checks.state = 'incomplete';
  input.evidence.checks.refresh = 'changed';
  input.evidence.reviews.threads = [{ id: 'historical', state: 'resolved', freshness: 'unknown', comments: [], path: 'src/a.mjs' }];
  input.evidence.target.state = 'changed';
  input.evidence.sources = [{ reference: { subject, path: 'absent.txt', startLine: 1, endLine: 1 },
    resolution: 'missing', binding: 'unknown' }];
  const overview = reviewOverview(input.evidence);
  assert(overview.observed.some((item) => item.text.includes('1 succeeded, 1 failed, 1 unknown execution')));
  assert(overview.observed.some((item) => item.text.includes('GitHub reported 1 cancelled')));
  assert(overview.observed.some((item) => item.text.includes('1 with an unconfirmed commit')));
  assert(overview.gaps.some((text) => text.includes('could not be confirmed current')));
  assert(overview.gaps.some((text) => text.includes('CI collection is incomplete')));
  assert(overview.gaps.some((text) => text.includes('0 of 1 requested file ranges')));
  const html = renderReviewHtml(input);
  assert(html.indexOf('CI collection is incomplete') < html.indexOf('A clean Codex review'));
  assert(!overview.observed.some((item) => item.text === 'Codex reported no findings on this head.'));
  assert(html.includes('Behavioural correctness has not been assessed.'));
  assert.deepEqual(input.evidence.checks.observations.map(({ execution }) => execution), ['success', 'failure', 'unknown']);
});

test('an edited, stale, wrong-commit or unverified review cannot become a current clean overview assertion', () => {
  for (const fields of [{ provenance: 'unverified' }, { freshness: 'stale' }, { commit: base }, { mechanism: 'codex-summary' },
    { findingDisposition: 'no-major-issues-reported' }]) {
    const input = report();
    input.evidence.reviews.observations = [{ ...clean, ...fields }];
    const overview = reviewOverview(input.evidence);
    assert(!overview.observed.some((item) => item.text === 'Codex reported no findings on this head.'));
    assert(overview.observed.some((item) => item.text.includes('could not be verified')));
  }
});

test('file navigation is pinned and escaped, with deletion links using the merge base and unsafe paths retained as text', () => {
  const special = 'src/a #?%".mjs';
  const input = report([file(special, 10), file('docs/old.md', 0, 9, 'D'), file('src/line\n<unsafe>.mjs', 1),
    file('src/../ambiguous.mjs', 1)]);
  const overview = reviewOverview(input.evidence);
  const files = Object.fromEntries(overview.files.map((file) => [file.path, file]));
  assert.equal(overview.pr, 'https://github.com/example/repository/pull/12');
  assert.equal(files[special].link, `https://github.com/example/repository/blob/${head}/src/a%20%23%3F%25%22.mjs`);
  assert.equal(files['docs/old.md'].link, `https://github.com/example/repository/blob/${base}/docs/old.md`);
  assert.equal(files['src/line\n<unsafe>.mjs'].link, null);
  assert.equal(files['src/../ambiguous.mjs'].link, null);
  const html = renderReviewHtml(input);
  assert(html.includes('Live PR diff'));
  assert(html.includes('before deletion'));
  assert(html.includes('src/line\\u{a}&lt;unsafe&gt;.mjs'));
  assert(!html.includes('<unsafe>'));
  assert(!renderReport(input).includes('src/line\n'));
  input.evidence.reviews.observations = [{ ...clean, link: 'javascript:alert(1)' }];
  assert(!renderReviewHtml(input).includes('href="javascript:'));
  input.evidence.subject = { ...subject, repository: '../repository' };
  assert.equal(reviewOverview(input.evidence).pr, null);
  assert(reviewOverview(input.evidence).files.every((item) => item.link === null));
});

test('empty comparisons, unavailable comparisons and repository errors remain distinct in the overview', () => {
  const empty = report();
  assert(renderReviewHtml(empty).includes('No files changed in this comparison.'));
  assert(!renderReviewHtml(empty).includes('The file comparison is unavailable.'));
  empty.evidence.reviews.footprint = groupReviewPaths({ state: 'unavailable', base, head, mergeBase: null, pathCount: null,
    gaps: ['comparison-not-available'], paths: [] }, [], [], []);
  assert(renderReviewHtml(empty).includes('The file comparison is unavailable.'));
  empty.inspection.diagnostics.push({ severity: 'error', code: 'REPOSITORY_UNAVAILABLE', message: 'The repository could not be read.' });
  for (const output of [renderReport(empty), renderReviewHtml(empty)]) {
    assert(output.includes('REPOSITORY_UNAVAILABLE'));
    assert(output.includes('The repository could not be read.'));
  }
});
