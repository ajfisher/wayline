import { parseArgs } from 'node:util';
import { captureRepositoryState } from './capture.mjs';
import { createGitHubAdapter } from './github.mjs';
import { reconcileRepository } from './reconcile.mjs';
import { renderReport } from './inspect.mjs';

const usage = 'Usage: wayline <init|doctor|plan> [repository] [--base local-ref] [--offline] [--json]\nPreview/diagnostics only; no apply or target writes.\n';
const escape = (value) => String(value).replace(/[\p{Cc}\p{Cf}]/gu, (character) => `\\u{${character.codePointAt(0).toString(16)}}`);
const jsonLines = (value) => JSON.stringify(value, null, 2).split('\n').map(escape);

function invocation(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true,
    options: { json: { type: 'boolean' }, offline: { type: 'boolean' }, base: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (positionals.length > 2 || (positionals[0] && !['init', 'doctor', 'plan'].includes(positionals[0]))) {
    throw new Error('Invalid command');
  }
  if (values.help) {
    return { help: true };
  }
  if (!positionals[0]) {
    throw new Error('Command required');
  }
  return { command: positionals[0], directory: positionals[1] ?? '.', ...values };
}

export function renderCommandReport(report) {
  const result = report.proposal ?? report.assessment;
  const lines = [`Wayline M1b ${escape(report.command)} — preview/diagnostics only (not a gate assessment)`,
    ...renderReport({ inspection: report.inspection }).split('\n').slice(1),
    `Reconciliation: ${escape(result.status)}`,
    `Input fingerprint: ${escape(result.inputFingerprint)}`,
  ];
  if (report.command === 'doctor') {
    lines.push('Diagnostic view only; no operations emitted.');
  } else if (!result.operations.length) {
    lines.push(`Operations: none (${escape(result.status)})`);
  } else {
    for (const operation of result.operations) {
      lines.push(`Operation: ${escape(operation.type)} ${escape(operation.path)}`,
        `Rule: ${escape(operation.ruleId)}`, `Reason: ${escape(operation.reason)}`,
        'Content (exact LF bytes, final newline):', ...operation.content.split('\n').map(escape),
        'Input snapshot:', ...jsonLines(operation.inputSnapshot),
        'Preconditions:', ...jsonLines(operation.preconditions));
    }
  }
  lines.push('Reconciliation diagnostics:');
  lines.push(...(result.diagnostics.length ? result.diagnostics.map((item) => escape(`${item.severity.toUpperCase()} ${item.code} (${item.state})${item.path ? ` ${item.path}` : ''}: ${item.message}`)) : ['None.']));
  lines.push('Prerequisites:', ...(result.prerequisites.length ? result.prerequisites.map(escape) : ['None.']),
    'Preservation constraints:', ...result.preservationConstraints.map(escape));
  return `${lines.join('\n')}\n`;
}

export async function runCommand(args, { capture = captureRepositoryState } = {}) {
  let input;
  try {
    input = invocation(args);
  } catch {
    return { exitCode: 2, stdout: '', stderr: usage };
  }
  if (input.help) {
    return { exitCode: 0, stdout: usage, stderr: '' };
  }
  try {
    const { report, state } = await capture(input.directory, { base: input.base,
      github: createGitHubAdapter({ offline: input.offline }),
    });
    const proposal = reconcileRepository(state);
    const assessment = { ...proposal };
    delete assessment.operations;
    delete assessment.inputSnapshot;
    const output = { version: 1, command: input.command, inspection: report.inspection,
      ...(input.command === 'doctor' ? { assessment } : { proposal }), metadata: report.metadata,
    };
    const errors = proposal.status === 'blocked' || report.inspection.diagnostics.some((item) => item.severity === 'error');
    return { exitCode: errors ? 1 : 0,
      stdout: input.json ? `${JSON.stringify(output, null, 2)}\n` : renderCommandReport(output), stderr: '',
    };
  } catch {
    return { exitCode: 2, stdout: '', stderr: 'Collection failed unexpectedly. No target changes were requested.\n' };
  }
}
