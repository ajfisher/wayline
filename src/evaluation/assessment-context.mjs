import { createHash } from 'node:crypto';
import { diffCommitted } from '../change-lines.mjs';
import { categoryFor } from '../change-purpose.mjs';
import { isSha1, localGit } from '../git.mjs';
import { parseRawPaths } from '../review-footprint.mjs';
import { readTextBlob } from '../source-evidence.mjs';
import { validPath } from './sources.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const limits = { paths: 24, blobBytes: 32 * 1024, sourceBytes: 64 * 1024, surroundingLines: 3 };

async function readSide(git, { mode, oid }) {
  if (mode === '000000') {
    return { state: 'absent' };
  }
  const identity = { mode, blob: oid };
  if (!['100644', '100755'].includes(mode)) {
    return { mode, object: oid, state: 'omitted', reason: 'non-regular-file' };
  }
  const content = await readTextBlob(git, oid, limits.blobBytes);
  if (content.diagnostic) {
    return { ...identity, state: 'omitted', reason: content.diagnostic, ...content.blobSize };
  }
  // Keep line terminators, including CRLF and a missing final LF, exactly as committed.
  return { ...identity, lines: content.text ? content.text.split(/(?<=\n)/) : [] };
}

// Export one contiguous changed span per side, retaining intervening unchanged lines.
function commonEdges(a, b) {
  let start = 0;
  let end = 0;
  const shared = Math.min(a.length, b.length);
  while (start < shared && a[start] === b[start]) {
    start++;
  }
  while (end < shared - start && a[a.length - end - 1] === b[b.length - end - 1]) {
    end++;
  }
  return [Math.max(0, start - limits.surroundingLines), Math.max(0, end - limits.surroundingLines)];
}

function excerpt(side, start, end, remaining) {
  if (!side.lines) {
    return side;
  }
  const { lines, ...identity } = side;
  const lineCount = lines.length;
  const text = lines.slice(start, lineCount - end).join('');
  if (Buffer.byteLength(text) > remaining) {
    return { ...identity, state: 'omitted', lineCount, reason: 'packet-source-byte-limit' };
  }
  return { ...identity, state: 'included', lineCount, startLine: lineCount ? start + 1 : null,
    endLine: lineCount ? lineCount - end : null, text,
    omittedUnchangedLines: [...(start ? [[1, start]] : []), ...(end ? [[lineCount - end + 1, lineCount]] : [])] };
}

// The CLI supplies the bundled case and PR-specific observations. No discovery of reviewer files.
export async function prepareAssessment(root, caseBytes, intentBytes, observations, expectedCaseSha256, expectedPr = 15, intentSnapshot) {
  const caseSha256 = sha256(caseBytes);
  if (expectedCaseSha256 && expectedCaseSha256 !== caseSha256) {
    throw new Error('Case bytes differ from the frozen baseline.');
  }
  const fixture = JSON.parse(decoder.decode(caseBytes));
  const comparison = `pr-${expectedPr}`;
  const { base, head, pr, changedPaths } = fixture.comparisons?.[comparison] ?? {};
  const { url, title, observedOn, originalRevision, bodySha256 } = fixture.intent;
  if (fixture.version !== 1 || pr !== expectedPr || !isSha1(base) || !isSha1(head) || observations.head !== head
    || !Array.isArray(changedPaths) || changedPaths.length > limits.paths || !changedPaths.every(validPath)
    || sha256(intentBytes) !== bodySha256) {
    throw new Error(`Invalid frozen PR #${expectedPr} comparison, intent or observation head.`);
  }
  const git = localGit(root, undefined, { committedComparison: true });
  const diff = await diffCommitted(git, ['--raw', '--no-abbrev'], base, head);
  const inventory = diff.ok && parseRawPaths(diff.stdout);
  if (!inventory || inventory.entries.length !== inventory.pathCount || inventory.unsafePathspec
    || JSON.stringify(inventory.entries.map(({ path }) => path).sort()) !== JSON.stringify([...changedPaths].sort())) {
    throw new Error('Committed path inventory unavailable or different from the frozen comparison.');
  }
  let remaining = limits.sourceBytes;
  const files = [];
  for (const entry of inventory.entries) {
    const before = await readSide(git, entry.before);
    const after = await readSide(git, entry.after);
    const [start, end] = commonEdges(before.lines ?? [], after.lines ?? []);
    const file = { path: entry.path, category: categoryFor(entry.path), status: entry.status };
    for (const [key, side] of [['before', before], ['after', after]]) {
      file[key] = excerpt(side, start, end, remaining);
      remaining -= Buffer.byteLength(file[key].text ?? '');
    }
    files.push(file);
  }
  const packet = { version: 1, comparison, caseSha256, repository: fixture.repository, pr, base, head,
    intent: { url, title, observedOn, originalRevision, bodySha256, text: decoder.decode(intentBytes), ...(intentSnapshot && { snapshot: intentSnapshot }) }, limits,
    observations: observations.records.map(({ kind, summary, link }) => ({ kind, summary, link })),
    scope: 'Changed regular-file excerpts and recorded observations only. Unchanged dependencies, runtime behaviour, required checks and behavioural acceptance are unassessed.',
    files };
  return { contextSha256: sha256(JSON.stringify(packet)), ...packet };
}
