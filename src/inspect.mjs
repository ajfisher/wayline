import { collectRepository } from './capture.mjs';

export async function inspectRepository(directory, options) {
  return (await collectRepository(directory, options)).report;
}

export function renderReport({ inspection }) {
  const repo = inspection.repository;
  const scriptEntries = inspection.inventory.filter((entry) => entry.scriptNames?.length);
  const lines = [
    'Wayline M1a — read-only repository inspection (not a gate assessment)',
    `Repository: ${repo?.githubRepository ?? 'unknown'} | HEAD: ${repo?.head ?? 'unknown'}`,
    `Branch: ${repo?.branch ?? 'detached/unknown'} | base: ${repo?.base.commit ?? 'unknown'} | dirty: ${repo?.dirty ?? 'unknown'}`,
    `GitHub metadata access: ${inspection.github.state}; checks/reviews/settings: unknown`,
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
    ...inspection.limitations,
  ];
  // Repository paths/content are untrusted even in terminal output.
  return lines.map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu, (character) => `\\u{${character.codePointAt(0).toString(16)}}`)).join('\n');
}
