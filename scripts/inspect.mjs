import { parseArgs } from 'node:util';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { createGitHubAdapter, isGitHubId } from '../src/github.mjs';
import { isSha1 } from '../src/git.mjs';
import { maxSourceReferences, parseSourceLocator } from '../src/source-evidence.mjs';

try {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { json: { type: 'boolean' }, offline: { type: 'boolean' }, base: { type: 'string' },
      source: { type: 'string', multiple: true }, commit: { type: 'string', multiple: true }, pr: { type: 'string', multiple: true } } });
  const sources = values.source?.map(parseSourceLocator) ?? [];
  const commits = values.commit ?? [];
  const numbers = values.pr ?? [];
  const pr = numbers.length ? Number(numbers[0]) : undefined;
  if (positionals.length > 1 || sources.length > maxSourceReferences || commits.length > 1 || numbers.length > 1
    || (numbers.length && (!isGitHubId(pr) || String(pr) !== numbers[0]))
    || (commits.length && (!(sources.length || pr) || !isSha1(commits[0])))) {
    throw new Error('Invalid inspection arguments.');
  }
  const report = await inspectRepository(positionals[0] ?? '.', {
    base: values.base, github: createGitHubAdapter({ offline: values.offline }),
    ...(sources.length || pr ? { evidence: { sources, commit: commits[0], pr } } : {}),
  });
  process.stdout.write(`${values.json ? JSON.stringify(report, null, 2) : renderReport(report)}\n`);
  process.exitCode = report.inspection.diagnostics.some((item) => item.severity === 'error') ? 1 : 0;
} catch {
  process.stderr.write('Usage: npm run inspect -- [repository] [--json] [--offline] [--base local-ref] [--pr number] [--source path:start[-end]] [--commit full-sha]\nInspection could not complete. No changes were requested.\n');
  process.exitCode = 2;
}
