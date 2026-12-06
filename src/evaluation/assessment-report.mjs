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

export function readCandidate(bytes, packet, { opening = false } = {}) {
  requireInput(bytes.length <= 32 * 1024, 'Candidate exceeds 32 KiB.');
  let candidate;
  try {
    candidate = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    throw new Error('Expected a UTF-8 JSON candidate.');
  }
  requireInput(candidate?.version === 1 && candidate.caseSha256 === packet.caseSha256 && candidate.comparison === packet.comparison
    && candidate.head === packet.head && candidate.contextSha256 === packet.contextSha256, 'Candidate belongs to a different case, head or packet.');
  const fields = ['version', 'caseSha256', 'contextSha256', 'comparison', 'head', 'changes', 'coverage'];
  requireInput(onlyKeys(candidate, opening ? [...fields, 'opening'] : fields),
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
  if (opening) {
    const view = candidate.opening;
    requireInput(onlyKeys(view, ['introduction', 'leads']) && prose(view.introduction, 360)
      && Array.isArray(view.leads) && view.leads.length <= 2, 'Expected an introduction and at most two lead changes.');
    const selected = new Set();
    for (const lead of view.leads) {
      requireInput(onlyKeys(lead, ['id', 'linkLabel']) && ids.has(lead.id) && !selected.has(lead.id) && prose(lead.linkLabel, 100),
        'Each lead must name a distinct candidate change and describe its first source link.');
      selected.add(lead.id);
    }
  }
  return candidate;
}

// Model prose is plain text. Only the renderer creates Markdown links and markup.
const md = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
  .replace(/[\\`*_{}[\]()#!|~]/g, '\\$&');
const rank = (c) => c.question ? 0 : ['routine', 'unclassified'].includes(c.kind) ? 2 : 1;

function sourceLink(pr, { commit, path, startLine, endLine }, label) {
  const link = committedFileLink(pr, commit, path);
  return link ? `[${md(label)}](<${link}${/\.md$/i.test(path) ? '?plain=1' : ''}#L${startLine}-L${endLine}>)` : md(label);
}

export function renderOpening(packet, { opening, changes, coverage }) {
  const pr = pullRequestLink(packet.repository, packet.pr);
  const lines = [md(opening.introduction), ''];
  const leads = new Map(opening.leads.map((lead) => [lead.id, lead.linkLabel]));
  for (const [id, label] of leads) {
    const change = changes.find((c) => c.id === id);
    lines.push(`*${change.kind}* · **${md(change.title)}** ${md(change.consequence)} ${sourceLink(pr, change.sources[0], label)}`, '');
  }
  if (!leads.size) {
    lines.push('Wayline selected no change for a first inspection.', '');
  }

  const { files } = packet;
  const omitted = files.filter((f) => [f.before, f.after].some((s) => s.state === 'omitted'));
  const cropped = files.filter((f) => [f.before, f.after].some((s) => s.omittedUnchangedLines?.length));
  const gaps = files.filter((f) => !coverage.some((c) => c.path === f.path && c.state === 'assessed'));
  const included = omitted.length ? `${files.length - omitted.length} of ${files.length}` : `all ${files.length}`;
  lines.push('<details>', `<summary>Changed sections included for ${included} files.</summary>`, '',
    `Unchanged lines around edits were trimmed in ${cropped.length} files.`,
    ...omitted.map((f) => `- Incomplete excerpts for ${md(f.path)}.`), ...gaps.map((f) => `- Assessment incomplete for ${md(f.path)}.`), '', '</details>', '');
  for (const record of packet.observations) {
    lines.push(`${md(record.summary)} [${md(record.kind)} record](<${record.link}>)`, '');
  }
  if (!packet.observations.length) {
    lines.push('No CI or review records were supplied for this comparison.', '');
  }
  const other = changes.filter((c) => !leads.has(c.id));
  if (other.length) {
    lines.push('<details>', '<summary>Other findings</summary>', '',
      ...other.map((c) => `- *${c.kind}* · ${md(c.consequence)} ${sourceLink(pr, c.sources[0], c.title)}`), '', '</details>', '');
  }
  return [...lines, '**After one skim and one click, did the screen take you to the lines you needed? Was a change Wayline picked worth inspecting, and why?**',
    '', '[Original assessment](candidate.json)', ''].join('\n');
}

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
    const sources = c.sources.map((s) => sourceLink(pr, s, `${s.commit === base ? 'Before' : 'After'} · ${s.path} L${s.startLine}–${s.endLine}`));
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
