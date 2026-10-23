import { parseArgs } from 'node:util';
import { inspectRepository, renderReport } from '../src/inspect.mjs';
import { createGitHubAdapter } from '../src/github.mjs';

try {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { json: { type: 'boolean' }, offline: { type: 'boolean' }, base: { type: 'string' } } });
  if (positionals.length > 1) {
    throw new Error('Use one repository path.');
  }
  const report = await inspectRepository(positionals[0] ?? '.', {
    base: values.base, github: createGitHubAdapter({ offline: values.offline }),
  });
  process.stdout.write(`${values.json ? JSON.stringify(report, null, 2) : renderReport(report)}\n`);
  process.exitCode = report.inspection.diagnostics.some((item) => item.severity === 'error') ? 1 : 0;
} catch {
  process.stderr.write('Usage: npm run inspect -- [repository] [--json] [--offline] [--base local-ref]\nInspection could not complete. No changes were requested.\n');
  process.exitCode = 2;
}
