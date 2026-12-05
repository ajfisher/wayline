import { readInput } from '../src/evaluation/input.mjs';
import { prepareAssessment } from '../src/evaluation/assessment-context.mjs';
import { readCandidate, renderAssessment } from '../src/evaluation/assessment-report.mjs';

const fixture = (name) => new URL('../docs/evaluation/wayline-14/' + name, import.meta.url);
try {
  const [action, root, candidate, ...extra] = process.argv.slice(2);
  if (!root || extra.length || !['context', 'report'].includes(action) || (action === 'report') !== Boolean(candidate)) {
    throw new Error('Usage: node scripts/assess-changes.mjs context REPO | report REPO CANDIDATE.json');
  }
  const packet = await prepareAssessment(root, await readInput(fixture('case.json')), await readInput(fixture('intent.md')),
    JSON.parse(await readInput(fixture('pr-15/observations.json'))), '74c21ace7b8869cf3a802f44290b74068820f82de19f104d7002db29b1804bf2');
  process.stdout.write(action === 'context'
    ? JSON.stringify(packet, null, 2) + '\n'
    : renderAssessment(packet, readCandidate(await readInput(candidate), packet)));
} catch (error) {
  process.stderr.write((error.code ? 'Assessment input could not be read.' : error.message) + '\n');
  process.exitCode = 2;
}
