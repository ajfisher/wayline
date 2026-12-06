import { committedFileLink, pullRequestLink } from '../review-overview.mjs';
import { sourceRange, validRange } from './sources.mjs';

const kinds = ['behaviour', 'contract', 'assumption', 'invariant', 'authority', 'operation', 'routine', 'unclassified'];
const prose = (value, max = 600) => typeof value === 'string' && value.trim().length > 0
  && value.length <= max && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) && !/(?:[a-z][a-z\d+.-]*:\/\/|\bwww\.)/i.test(value);
const intentSnapshot = 'https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md';

function requireInput(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const onlyKeys = (value, fields) => value && typeof value === 'object'
  && !Array.isArray(value) && Object.keys(value).every((key) => fields.includes(key));

function citedExcerpt(packet, value) {
  const range = sourceRange(value);
  if (!validRange(range) || ![packet.base, packet.head].includes(range.commit)) {
    return false;
  }
  const side = packet.files.find((file) => file.path === range.path)?.[range.commit === packet.head ? 'after' : 'before'];
  return side?.state === 'included' && range.startLine >= side.startLine && range.endLine <= side.endLine;
}

export function readCandidate(bytes, packet) {
  requireInput(bytes.length <= 32 * 1024, 'Candidate exceeds 32 KiB.');
  let candidate;
  try {
    candidate = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    throw new Error('Expected a UTF-8 JSON candidate.');
  }
  requireInput(candidate?.version === 1 && candidate.caseSha256 === packet.caseSha256 && candidate.comparison === packet.comparison
    && candidate.head === packet.head && candidate.contextSha256 === packet.contextSha256, 'Candidate belongs to a different case, head or packet.');
  requireInput(onlyKeys(candidate, ['version', 'caseSha256', 'contextSha256', 'comparison', 'head', 'changes', 'coverage']),
    'Unexpected candidate fields.');
  const { changes, coverage } = candidate;
  requireInput(Array.isArray(changes) && changes.length <= 8, 'Expected at most eight candidate changes.');
  const ids = new Set();
  const intent = packet.intent.text.split('\n');
  for (const change of changes) {
    requireInput(onlyKeys(change, ['id', 'kind', 'title', 'consequence', 'intentLines', 'intentRelation', 'sources', 'uncertainty', 'question'])
      && typeof change.id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/u.test(change.id) && !ids.has(change.id)
      && kinds.includes(change.kind) && prose(change.title, 100) && prose(change.consequence) && prose(change.intentRelation)
      && prose(change.uncertainty) && (change.question === null || prose(change.question)),
    'Invalid or duplicate candidate change. Each needs a consequence, intent relation and uncertainty.');
    ids.add(change.id);
    requireInput(Array.isArray(change.intentLines) && change.intentLines.length > 0 && change.intentLines.length <= 8
      && change.intentLines.every((n) => Number.isSafeInteger(n) && n > 0 && intent[n - 1]?.trim()), 'Invalid frozen intent citation.');
    requireInput(Array.isArray(change.sources) && change.sources.length > 0 && change.sources.length <= 4
      && change.sources.every((s) => citedExcerpt(packet, s)), 'Source citation is malformed or outside the supplied committed excerpts.');
  }
  requireInput(Array.isArray(coverage) && coverage.length <= packet.files.length, 'Invalid candidate path coverage.');
  const paths = new Set();
  for (const item of coverage) {
    const file = packet.files.find((file) => file.path === item?.path);
    requireInput(onlyKeys(item, ['path', 'state', 'note']) && file && !paths.has(item.path) && ['assessed', 'unclassified', 'omitted'].includes(item.state)
      && (prose(item.note) || (item.state === 'assessed' && item.note === undefined)), 'Invalid or duplicate coverage entry.');
    requireInput(item.state !== 'assessed' || [file.before, file.after].every((side) => side.state !== 'omitted'),
      'A file with omitted source cannot claim full assessment.');
    paths.add(item.path);
  }
  return candidate;
}

// Model prose is plain text. Only the renderer creates Markdown links and markup.
const md = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
  .replace(/[\\`*_{}[\]()#!|~]/g, '\\$&');
const rank = (c) => c.question ? 0 : ['routine', 'unclassified'].includes(c.kind) ? 2 : 1;

export function renderAssessment(packet, { changes, coverage }) {
  const pr = pullRequestLink(packet.repository, packet.pr);
  const { base, head, files } = packet;
  const questions = changes.filter((c) => c.question).length;
  const lines = [`# PR #${packet.pr} · Candidate changes against issue #14`, '',
    `**Frozen goal** ${md(packet.intent.title)}`, '',
    `${changes.length} advisory candidates across ${files.length} changed paths, with ${questions} human question${questions === 1 ? '' : 's'}. Questions come first, followed by other candidates and routine or unclassified work. Order within each group follows the assessor.`, '',
    `[Frozen goal](${intentSnapshot}) · [Compared commits](https://github.com/${packet.repository}/compare/${base}...${head})`, '',
    'Each cited range was located in the supplied Git excerpts. Whether it supports the proposed consequence remains open for independent review.', ''];
  for (const c of [...changes].sort((a, b) => rank(a) - rank(b))) {
    const sources = c.sources.map(({ path, commit, startLine, endLine }) => {
      const link = committedFileLink(pr, commit, path);
      const label = md(`${commit === base ? 'Before' : 'After'} · ${path} L${startLine}–${endLine}`);
      return link ? `[${label}](<${link}${/\.md$/i.test(path) ? '?plain=1' : ''}#L${startLine}-L${endLine}>)` : label;
    });
    const intent = c.intentLines.map((n) => `[L${n}](${intentSnapshot}?plain=1#L${n})`).join(', ');
    lines.push(`## ${md(c.title)}`, '', ...(c.question ? [`**Human question** ${md(c.question)}`, ''] : []),
      `*${c.kind}* · ${md(c.consequence)}`, '',
      `**Goal** ${md(c.intentRelation)} ${intent}`, '', `**Uncertainty** ${md(c.uncertainty)}`, '',
      sources.join(' · '), '');
  }
  lines.push('## Evidence and coverage', '', ...packet.observations.map((o) => `- ${md(o.summary)} [Record](${o.link})`), '',
    packet.scope, '');
  const byPath = new Map(coverage.map((c) => [c.path, c]));
  const gaps = files.filter((f) => byPath.get(f.path)?.state !== 'assessed'
    || [f.before, f.after].some((s) => s.state === 'omitted'));
  const cropped = files.filter((f) => [f.before, f.after].some((s) => s.omittedUnchangedLines?.length)).length;
  const omitted = files.flatMap((f) => [f.before, f.after]).filter((s) => s.state === 'omitted').length;
  lines.push(`The assessor declared the changed spans assessed on ${files.length - gaps.length} of ${files.length} paths. The packet cropped unchanged context on ${cropped} path${cropped === 1 ? '' : 's'} and omitted ${omitted} entire file version${omitted === 1 ? '' : 's'}.`, '');
  for (const f of gaps) {
    const c = byPath.get(f.path);
    lines.push(`- ${md(f.path)} — ${c?.state ?? 'unreported'}${c?.note ? '. ' + md(c.note) : ''}`);
  }
  lines.push('', '<details><summary>All changed paths and context limits</summary>', '',
    'Omitted numbered ranges below are unchanged lines outside the excerpt. An omitted whole side has its own reason.', '');
  for (const f of files) {
    const context = ['before', 'after'].flatMap((key) => {
      const s = f[key];
      if (s.state === 'omitted') {
        return [`${key} omitted (${s.reason})`];
      }
      return s.omittedUnchangedLines?.length ? [`${key} omitted L${s.omittedUnchangedLines.map((pair) => pair.join('–')).join(', L')}`] : [];
    });
    const c = byPath.get(f.path);
    lines.push(`- ${md(f.path)} · ${c?.state ?? 'unreported'}${c?.state === 'assessed' && c.note ? '. ' + md(c.note) : ''}${context.length ? ' · ' + context.join(' / ') : ''}`);
  }
  return [...lines, '', '</details>', ''].join('\n');
}
