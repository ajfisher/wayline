import { parseArgs } from 'node:util';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { createGitHubAdapter } from '../src/github.mjs';
import { isSha1 } from '../src/git.mjs';
import { maxSourceReferences, parseSourceLocator } from '../src/source-evidence.mjs';

try {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { json: { type: 'boolean' }, offline: { type: 'boolean' }, base: { type: 'string' },
      source: { type: 'string', multiple: true }, commit: { type: 'string', multiple: true } } });
  const sources = values.source?.map(parseSourceLocator) ?? [];
  const commits = values.commit ?? [];
  if (positionals.length > 1 || sources.length > maxSourceReferences || commits.length > 1
    || (commits.length && (!sources.length || !isSha1(commits[0])))) {
    throw new Error('Invalid inspection arguments.');
  }
  const report = await inspectRepository(positionals[0] ?? '.', {
    base: values.base, github: createGitHubAdapter({ offline: values.offline }),
    ...(sources.length ? { evidence: { sources, commit: commits[0] } } : {}),
  });
  process.stdout.write(`${values.json ? JSON.stringify(report, null, 2) : renderReport(report)}\n`);
  process.exitCode = report.inspection.diagnostics.some((item) => item.severity === 'error') ? 1 : 0;
} catch {
  process.stderr.write('Usage: npm run inspect -- [repository] [--json] [--offline] [--base local-ref] [--source path:start[-end]] [--commit full-sha]\nInspection could not complete. No changes were requested.\n');
  process.exitCode = 2;
}
