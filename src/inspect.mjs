import { performance } from 'node:perf_hooks';
import { collectRepository } from './capture.mjs';
import { observeEvidence, renderEvidence } from './evidence.mjs';
import { renderOverview } from './review-overview.mjs';

export async function inspectRepository(directory, options) {
  const started = performance.now();
  const { report } = await collectRepository(directory, options);
  if (!options?.evidence) {
    return report;
  }
  const evidence = await observeEvidence(report.inspection.repository, options.evidence, options);
  return { ...report, evidence, metadata: { ...report.metadata, observedAt: new Date().toISOString(),
    elapsedMs: Math.round((performance.now() - started) * 100) / 100 } };
}

export function renderReport({ inspection, evidence }) {
  const safe = (lines) => lines.map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu,
    (character) => `\\u{${character.codePointAt(0).toString(16)}}`)).join('\n');
  if (evidence?.reviews) {
    return safe(renderOverview(evidence, inspection.diagnostics));
  }
  const repo = inspection.repository;
  const scriptEntries = inspection.inventory.filter((entry) => entry.scriptNames?.length);
  const lines = [
    evidence
      ? 'Wayline — read-only repository and evidence inspection (not a gate assessment)'
      : 'Wayline M1a — read-only repository inspection (not a gate assessment)',
    `Repository: ${repo?.githubRepository ?? 'unknown'} | HEAD: ${repo?.head ?? 'unknown'}`,
    `Branch: ${repo?.branch ?? 'detached/unknown'} | base: ${repo?.base.commit ?? 'unknown'} | dirty: ${repo?.dirty ?? 'unknown'}`,
    evidence ? `GitHub metadata access (inventory probe): ${inspection.github.state}` : `GitHub metadata access: ${inspection.github.state}; checks/reviews/settings: unknown`,
    ...inspection.inventory.map((entry) => `${entry.state.toUpperCase()} ${entry.path} [${entry.roles.join(', ')}; ${entry.preserve ? 'preserve' : 'not present'}]`),
    'Intent pointers (discovered; targets unverified):',
    ...(inspection.intentPointers.length
      ? inspection.intentPointers.map((pointer) => `  source: ${pointer.source} | type: ${pointer.kind} | target: ${pointer.target}`)
      : ['  None discovered; coverage may be incomplete.']),
    'Package script names (not executed):',
    ...(scriptEntries.length
      ? scriptEntries.map((entry) => `  ${entry.path}: ${entry.scriptNames.join(', ')}`)
      : ['  None discovered; package content may be absent, unreadable or have no scripts.']),
    ...inspection.diagnostics.map((item) => `${item.severity.toUpperCase()} ${item.code} (${item.state})${item.path ? ` ${item.path}` : ''}: ${item.message}`),
    ...inspection.limitations.map((line) => evidence ? `Inventory: ${line}` : line),
    ...(evidence ? renderEvidence(evidence) : []),
  ];
  // Repository paths/content are untrusted even in terminal output.
  return safe(lines);
}
