import { renderReport } from './inspect.mjs';
import { reviewBriefing } from './review-briefing.mjs';

const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll('\'', '&#39;');
const safeText = (value) => escape(String(value).replace(/[\p{Cc}\p{Cf}]/gu, (character) => `\\u{${character.codePointAt(0).toString(16)}}`));

function item({ text, link, details, detailLabel }) {
  const url = typeof link === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/[1-9]\d*#(?:issuecomment-|discussion_r|pullrequestreview-)[1-9]\d*$/.test(link)
    ? `<a href="${escape(link)}">GitHub ${escape(link.split('#')[1])}</a>`
    : '';
  return `<li>${safeText(text)} ${url}${details?.length
    ? `<details><summary>${safeText(detailLabel)} (${details.length})</summary><ul>${details.map(item).join('')}</ul></details>`
    : ''}</li>`;
}

export function renderReviewHtml(report) {
  const sections = reviewBriefing(report.evidence).map(({ title, rows, fold }) => {
    const list = `<ul>${rows.map(item).join('\n')}</ul>`;
    return fold ? `<details><summary>${safeText(title)}</summary>${list}</details>` : `<section><h2>${safeText(title)}</h2>${list}</section>`;
  });
  const details = renderReport({ ...report, evidence: { ...report.evidence, reviews: undefined } });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Wayline review evidence</title>
<style>
:root{color-scheme:light dark;font:16px/1.55 system-ui,sans-serif}
body{margin:0}main{max-width:72rem;margin:auto;padding:clamp(1rem,3vw,2.5rem);overflow-wrap:anywhere}
h1,h2{line-height:1.25}section,main>details{border-block-start:1px solid color-mix(in srgb,currentColor 25%,transparent);padding:.65rem 0}
ul{padding-inline-start:1.5rem}li{margin:.4rem 0}summary{cursor:pointer;font-weight:650}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}a{text-underline-offset:.15em}
</style></head><body><main>
<h1>Wayline review evidence</h1>
<p>Read-only observations. No gate, behavioural acceptance or merge authority.</p>
${sections.join('\n')}
<details><summary>Selected file ranges, CI and repository inventory</summary><pre>${escape(details)}</pre></details>
</main></body></html>`;
}
