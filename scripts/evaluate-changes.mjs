import { dirname, join } from 'node:path';
import { evaluateChanges } from '../src/evaluation/compare.mjs';
import { readInput } from '../src/evaluation/input.mjs';

try {
  const [root, manifest, comparison, reference, candidate, adjudication, ...extra] = process.argv.slice(2);
  if (!root || !manifest || !comparison || !reference || !candidate || extra.length) {
    throw new Error('Usage: node scripts/evaluate-changes.mjs REPO CASE.json COMPARISON REFERENCE.json CANDIDATE.json [ADJUDICATION.json]');
  }
  const report = await evaluateChanges(root, comparison, {
    caseBytes: await readInput(manifest),
    intentBytes: await readInput(join(dirname(manifest), 'intent.md')),
    referenceBytes: await readInput(reference),
    candidateBytes: await readInput(candidate),
    adjudicationBytes: adjudication ? await readInput(adjudication) : undefined,
  });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  // Filesystem errors may expose private paths; validation errors are bounded.
  process.stderr.write(`${error.code ? 'Evaluation input could not be read.' : error.message}\n`);
  process.exitCode = 2;
}
