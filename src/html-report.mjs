import { renderReport } from './inspect.mjs';
import { reviewBriefing } from './review-briefing.mjs';
import { reviewOverview } from './review-overview.mjs';

const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll('\'', '&#39;');
const safeText = (value) => escape(String(value).replace(/[\p{Cc}\p{Cf}]/gu, (character) => `\\u{${character.codePointAt(0).toString(16)}}`));
const number = (value) => Number.isSafeInteger(value) ? value.toLocaleString('en-US') : 'unknown';

function safeLink(link) {
  if (typeof link !== 'string') {
    return null;
  }
  try {
    const url = new URL(link);
    if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.href !== link) {
      return null;
    }
    const pr = /^\/[\w-]+\/[\w.-]+\/pull\/[1-9]\d*(?:\/files)?$/.test(url.pathname)
      && (!url.hash || /^#(?:issuecomment-|discussion_r|pullrequestreview-)[1-9]\d*$/.test(url.hash));
    const file = /^\/[\w-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\/.+/.test(url.pathname) && !url.hash;
    return pr || file ? link : null;
  } catch {
    return null;
  }
}

function link(text, url, className = '') {
  const href = safeLink(url);
  return href ? `<a${className ? ` class="${className}"` : ''} href="${escape(href)}">${safeText(text)}</a>` : safeText(text);
}

function item({ text, link: url, details, detailLabel }) {
  return `<li>${safeText(text)} ${url ? link('View original record', url) : ''}${details?.length
    ? `<details><summary>${safeText(detailLabel)} (${details.length})</summary><ul>${details.map(item).join('')}</ul></details>`
    : ''}</li>`;
}

function scale({ additions, deletions }) {
  return additions === null ? 'Line counts unknown' : `+${number(additions)} / −${number(deletions)}`;
}

function fileRows(files) {
  return files.map((file) => `<li class="file-row"><div><span class="file-name">${link(file.path, file.link)}</span>
<span class="file-meta">${safeText(file.label)}${file.status === 'D' ? ' · before deletion' : ''}</span></div>
<span class="file-scale">${scale(file.lines)}</span></li>`).join('\n');
}

function overviewHtml(overview) {
  const share = (value) => value === null ? '—' : value > 0 && value < 1 ? '&lt;1%' : `${Math.round(value)}%`;
  const categories = overview.categories.map((category, i) => `<tr><th scope="row"><span class="swatch color-${i % 6}"></span>${safeText(category.label)}</th>
<td>${number(category.files)}</td><td class="numeric">${scale(category)}${category.unknownLineFiles ? `<small>${category.unknownLineFiles} without line counts</small>` : ''}</td><td>${share(category.share)}</td></tr>`).join('\n');
  const bar = overview.categories.filter((category) => category.additions > 0).map((category) => {
    const i = overview.categories.indexOf(category);
    return `<span class="color-${i % 6}" style="flex-grow:${category.additions}"></span>`;
  }).join('');
  const gaps = overview.gaps.length ? `<ul class="gaps">${overview.gaps.map((gap) => `<li>${safeText(gap)}</li>`).join('')}</ul>` : '';
  return `<header>
<div><h1>${link(overview.title, overview.pr)}</h1><p class="commit">Selected commit <code>${overview.commit}</code></p></div>
<nav aria-label="Review navigation">${link('Open pull request', overview.pr, 'button')}${overview.diff ? link('Live PR diff', overview.diff, 'button') : ''}<a href="#all-files" class="button">All files</a></nav>
</header>
<p class="volume"><strong>${overview.fileCount === null ? 'Unknown file count' : number(overview.fileCount) + ' files changed'}</strong><span>${scale(overview.totals)} ${overview.partial ? 'measured ' : ''}lines</span></p>
<div class="overview">
<section class="distribution" aria-labelledby="distribution-title"><h2 id="distribution-title">Where changes are</h2>
${bar ? `<div class="distribution-bar" aria-hidden="true">${bar}</div>` : ''}
${categories ? `<table><thead><tr><th scope="col">Purpose</th><th scope="col">Files</th><th scope="col">Measured lines</th><th scope="col">Share</th></tr></thead><tbody>${categories}</tbody></table>` : `<p>${overview.fileCount === 0 && overview.comparisonState === 'complete' ? 'No files changed in this comparison.' : 'The file comparison is unavailable.'}</p>`}
<p class="caption">Share of measured additions, from merge base to selected head.</p></section>
<section class="starting" aria-labelledby="starting-title"><div class="section-heading"><h2 id="starting-title">Starting points by change volume</h2><a href="#all-files">All files</a></div>
<p class="caption">Ordered by measured additions + deletions.</p>
${overview.largest.length ? `<ul class="file-list">${fileRows(overview.largest)}</ul>` : '<p>No files have measured line counts. Inspect the complete listing below.</p>'}
${overview.largest.length > 2 ? `<p class="caption phone-more">${overview.largest.length - 2} more starting files in <a href="#all-files">All files</a>.</p>` : ''}</section>
<aside class="evidence" aria-label="Evidence and unknowns">${gaps}<h2>Observed checks and reviews</h2>
<ul class="observations">${overview.observed.map((record) => `<li class="observation ${record.tone}"><span class="marker" aria-hidden="true">${record.tone === 'positive' ? '✓' : record.tone === 'attention' ? '!' : '?'}</span><span>${link(record.text, record.link)}</span></li>`).join('')}</ul>
<div class="judgement"><h2>Needs human judgement</h2><p>${safeText(overview.judgement)}</p></div>
<details class="requested"><summary>Requested file ranges</summary><p>${safeText(overview.requested)}</p><p>These are files and lines explicitly selected for this report. Their relevance to the intended behaviour remains unassessed.</p></details>
</aside>
${overview.controls.length ? `<section class="touchpoints"><h2>Policy and configuration touchpoints</h2><ul class="file-list">${fileRows(overview.controls)}</ul>${overview.otherControls ? `<p class="caption">${overview.otherControls} more in the complete listing below.</p>` : ''}</section>` : ''}
</div>`;
}

export function renderReviewHtml(report) {
  const overview = reviewOverview(report.evidence, report.inspection.diagnostics);
  const sections = reviewBriefing(report.evidence).map(({ title, rows }) =>
    `<section><h3>${safeText(title)}</h3><ul>${rows.map(item).join('\n')}</ul></section>`);
  const inventory = renderReport({ ...report, evidence: { ...report.evidence, reviews: undefined } });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${safeText(overview.title)} · Wayline review</title>
<style>
:root {
  color-scheme:light dark;
  --bg:#f5f6f8;
  --paper:#fff;
  --ink:#1d2839;
  --muted:#536176;
  --line:#e0e5ed;
  --accent:#315fa4;
  --tint:#f0f4fa;
  --good:#247449;
  --caution:#8b5b15;
  font:15px/1.5 system-ui,sans-serif
}
* {
  box-sizing:border-box
}
body {
  margin:0;
  background:var(--bg);
  color:var(--ink)
}
main {
  max-width:1160px;
  margin:24px auto;
  padding:28px 32px;
  background:var(--paper);
  border:1px solid var(--line);
  border-radius:14px;
  overflow-wrap:anywhere
}
a {
  color:var(--accent);
  text-underline-offset:3px
}
a:focus-visible,summary:focus-visible {
  outline:3px solid var(--accent);
  outline-offset:4px
}
header {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:18px
}
h1 {
  font-size:23px;
  line-height:1.25;
  margin:0
}
h1 a {
  color:inherit;
  text-decoration:none
}
h1 a:hover {
  text-decoration:underline
}
.commit {
  margin:5px 0 0;
  color:var(--muted);
  font-size:13px
}
nav {
  display:flex;
  flex-wrap:wrap;
  gap:8px
}
.button {
  padding:9px 12px;
  border:1px solid var(--line);
  border-radius:7px;
  text-decoration:none;
  white-space:nowrap;
  font-size:13px;
  min-height:40px
}
.volume {
  display:flex;
  align-items:baseline;
  flex-wrap:wrap;
  gap:8px 22px;
  margin:22px 0 24px
}
.volume strong {
  font-size:28px;
  letter-spacing:-.7px
}
.volume span {
  font-size:19px;
  color:var(--muted);
  font-variant-numeric:tabular-nums
}
.overview {
  display:grid;
  grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);
  grid-template-areas:"distribution evidence" "starting evidence" "touchpoints evidence";
  gap:24px 30px
}
.distribution {
  grid-area:distribution
}
.starting {
  grid-area:starting
}
.touchpoints {
  grid-area:touchpoints
}
.evidence {
  grid-area:evidence;
  align-self:start;
  background:var(--tint);
  border-radius:10px;
  padding:20px
}
h2 {
  font-size:17px;
  line-height:1.3;
  margin:0 0 12px
}
h3 {
  font-size:16px
}
.caption {
  font-size:12px;
  color:var(--muted);
  margin:9px 0 0
}
.section-heading {
  display:flex;
  justify-content:space-between;
  gap:12px;
  align-items:baseline
}
.section-heading a {
  font-size:12px;
  white-space:nowrap
}
.distribution-bar {
  display:flex;
  height:10px;
  gap:3px;
  border-radius:6px;
  overflow:hidden;
  margin:16px 0
}
.distribution-bar span {
  flex-basis:0;
  min-width:1px
}
.color-0 {
  background:#4c75b8
}
.color-1 {
  background:#778eab
}
.color-2 {
  background:#5d998c
}
.color-3 {
  background:#a98b58
}
.color-4 {
  background:#9079ab
}
.color-5 {
  background:#7d858f
}
table {
  border-collapse:collapse;
  width:100%;
  font-size:13px
}
th,td {
  padding:8px 0;
  text-align:right;
  border-bottom:1px solid var(--line);
  vertical-align:top
}
thead th {
  font-size:11px;
  font-weight:500;
  color:var(--muted)
}
th:first-child {
  text-align:left;
  padding-right:10px
}
tbody th {
  font-weight:550
}
.swatch {
  display:inline-block;
  width:8px;
  height:8px;
  border-radius:2px;
  margin-right:8px
}
.numeric small {
  display:block;
  font-size:10px;
  white-space:normal;
  color:var(--muted)
}
.phone-more {
  display:none
}
.numeric {
  white-space:nowrap;
  font-variant-numeric:tabular-nums
}
td {
  padding-left:10px
}
ul {
  padding-left:20px
}
li {
  margin:5px 0
}
.observations,.file-list {
  list-style:none;
  padding:0;
  margin:0
}
.observation {
  display:flex;
  gap:10px;
  margin:0 0 13px;
  font-size:14px
}
.marker {
  flex:0 0 19px;
  width:19px;
  height:19px;
  line-height:17px;
  margin-top:2px;
  border:1px solid currentColor;
  border-radius:50%;
  text-align:center;
  font-weight:650;
  font-size:12px;
  color:var(--muted)
}
.positive .marker {
  color:var(--good)
}
.attention .marker {
  color:var(--caution)
}
.judgement {
  border-top:1px solid var(--line);
  padding-top:16px;
  margin-top:16px
}
.judgement h2 {
  font-size:15px;
  margin-bottom:8px
}
.judgement p {
  margin:0;
  font-size:14px
}
.gaps {
  font-size:13px;
  padding-left:18px;
  margin:0 0 16px;
  color:var(--caution)
}
.requested {
  margin-top:14px;
  font-size:12px;
  color:var(--muted)
}
.requested summary {
  font-weight:550
}
.requested p {
  margin:8px 0
}
.file-row {
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  gap:12px;
  padding:10px 0;
  border-bottom:1px solid var(--line);
  margin:0
}
.file-name {
  font:13px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;
  display:block
}
.file-name a {
  color:var(--ink)
}
.file-meta {
  display:block;
  font-size:12px;
  margin-top:3px;
  color:var(--muted)
}
.file-scale {
  font-size:12px;
  white-space:nowrap;
  font-variant-numeric:tabular-nums
}
.audit {
  border-top:1px solid var(--line);
  margin-top:24px;
  padding-top:4px
}
.audit>summary {
  padding:14px 0;
  min-height:48px;
  font-weight:600
}
.audit p {
  font-size:13px;
  color:var(--muted)
}
summary {
  cursor:pointer
}
pre {
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  font-size:12px
}
.audit section {
  border-top:1px solid var(--line);
  padding-top:4px;
  font-size:13px
}
.audit li {
  margin:7px 0
}
.audit details summary {
  min-height:36px;
  padding:6px 0
}
@media(prefers-color-scheme:dark) {
  :root {
    --bg:#14191f;
    --paper:#1c232b;
    --ink:#e0e7ee;
    --muted:#a9b6c5;
    --line:#374350;
    --accent:#9cbee9;
    --tint:#242e39;
    --good:#80c6a0;
    --caution:#e1b777
  }
}
@media(max-width:720px) {
  main {
    margin:0;
    border:0;
    border-radius:0;
    padding:16px 18px
  }
  header {
    display:block
  }
  h1 {
    font-size:21px
  }
  nav {
    margin-top:8px
  }
  .button {
    min-height:44px;
    padding:11px 10px
  }
  .volume {
    margin:14px 0;
    gap:4px 14px
  }
  .volume strong {
    font-size:25px
  }
  .volume span {
    font-size:16px
  }
  .overview {
    display:flex;
    flex-direction:column;
    gap:18px
  }
  .evidence {
    padding:14px;
    width:100%
  }
  .starting .file-row:nth-child(n+3) {
    display:none
  }
  .phone-more {
    display:block
  }
  .observation {
    margin-bottom:10px
  }
  .judgement {
    margin-top:12px;
    padding-top:12px
  }
  h2 {
    font-size:16px
  }
  .caption {
    font-size:11px
  }
  table {
    font-size:12px
  }
  th,td {
    padding-top:6px;
    padding-bottom:6px
  }
  td {
    padding-left:7px
  }
  .swatch {
    margin-right:5px
  }
  .file-row {
    gap:8px;
    padding:8px 0
  }
  .file-name {
    font-size:12px
  }
  .file-scale {
    font-size:11px
  }
  .audit>summary,.requested>summary {
    min-height:44px
  }
}
@media print {
  body {
    background:#fff
  }
  main {
    margin:0;
    max-width:none;
    border:0;
    padding:0
  }
  .evidence {
    break-inside:avoid
  }
}
</style></head><body><main>
${overviewHtml(overview)}
<details id="all-files" class="audit"><summary>All ${overview.files.length} listed changed files</summary>
<p>Links open the committed file. Deleted files open their version before deletion. Publication of local Git objects to GitHub remains unverified.</p><ul class="file-list">${fileRows(overview.files)}</ul></details>
<details class="audit" id="evidence-details"><summary>Detailed evidence, comparison and review history</summary>
${sections.join('\n')}</details>
<details class="audit"><summary>Requested ranges, CI and repository inventory</summary><pre>${escape(inventory)}</pre></details>
</main></body></html>`;
}
