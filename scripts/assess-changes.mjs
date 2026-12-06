import { readInput } from '../src/evaluation/input.mjs';
import { prepareAssessment } from '../src/evaluation/assessment-context.mjs';
import { readCandidate, renderAssessment, renderOpening } from '../src/evaluation/assessment-report.mjs';

const fixture = (name) => new URL('../docs/evaluation/' + name, import.meta.url);

async function loadPacket(root, fresh) {
  if (fresh) {
    const bytes = await readInput(fixture('cli-truncate-19/case.json'));
    const { intent, observations } = JSON.parse(bytes);
    return prepareAssessment(root, bytes, Buffer.from(intent.body), observations, '3277a64666c4a249493b8a8fd9a2bbb9379e119c0243dec9e16f1d8fadeb8795', 19);
  }
  return prepareAssessment(root, await readInput(fixture('wayline-14/case.json')), await readInput(fixture('wayline-14/intent.md')),
    JSON.parse(await readInput(fixture('wayline-14/pr-15/observations.json'))), '74c21ace7b8869cf3a802f44290b74068820f82de19f104d7002db29b1804bf2');
}

try {
  const args = process.argv.slice(2);
  const fresh = args[0] === '--case' && args[1] === 'cli-truncate-19';
  const [action, root, candidate, ...extra] = fresh ? args.slice(2) : args;
  const view = fresh ? 'opening' : 'report';
  if (!root || extra.length || !['context', view].includes(action) || (action === view) !== Boolean(candidate)) {
    throw new Error('Usage: node scripts/assess-changes.mjs context REPO | report REPO CANDIDATE.json; with --case cli-truncate-19 use context REPO | opening REPO CANDIDATE.json');
  }
  const packet = await loadPacket(root, fresh);
  if (action === 'context') {
    process.stdout.write(JSON.stringify(packet, null, 2) + '\n');
  } else {
    const assessment = readCandidate(await readInput(candidate), packet, { opening: fresh });
    process.stdout.write(fresh ? renderOpening(packet, assessment) : renderAssessment(packet, assessment));
  }
} catch (error) {
  process.stderr.write((error.code ? 'Assessment input could not be read.' : error.message) + '\n');
  process.exitCode = 2;
}
