import { readInput } from '../src/evaluation/input.mjs';
import { prepareAssessment } from '../src/evaluation/assessment-context.mjs';
import { readCandidate, renderAssessment, renderOpening } from '../src/evaluation/assessment-report.mjs';

const fixture = (name) => new URL('../docs/evaluation/' + name, import.meta.url);
const trials = [
  { name: 'cli-truncate-19', pr: 19, openingVersion: 1, digest: '3277a64666c4a249493b8a8fd9a2bbb9379e119c0243dec9e16f1d8fadeb8795' },
  { name: 'pretty-bytes-88', pr: 88, openingVersion: 2, digest: 'b872d56c0be0d7486ae37369b265b717ab7538076e096a4ce2d8329e8c38db96',
    intentSnapshot: 'https://github.com/ajfisher/wayline/blob/8b66ddb4de6c64e10bbadabee4763d5b025c01c4/docs/evaluation/pretty-bytes-88/intent.md' },
];

async function loadPacket(root, trial) {
  if (trial) {
    const bytes = await readInput(fixture(`${trial.name}/case.json`));
    const { intent, observations } = JSON.parse(bytes);
    const goal = trial.intentSnapshot ? await readInput(fixture(`${trial.name}/intent.md`)) : Buffer.from(intent.body);
    return prepareAssessment(root, bytes, goal, observations, trial.digest, trial.pr, trial.intentSnapshot);
  }
  return prepareAssessment(root, await readInput(fixture('wayline-14/case.json')), await readInput(fixture('wayline-14/intent.md')),
    JSON.parse(await readInput(fixture('wayline-14/pr-15/observations.json'))), '74c21ace7b8869cf3a802f44290b74068820f82de19f104d7002db29b1804bf2');
}

try {
  const args = process.argv.slice(2);
  const trial = args[0] === '--case' && trials.find((entry) => entry.name === args[1]);
  const [action, root, candidate, ...extra] = trial ? args.slice(2) : args;
  const view = trial ? 'opening' : 'report';
  if (!root || extra.length || !['context', view].includes(action) || (action === view) !== Boolean(candidate)) {
    throw new Error('Usage: node scripts/assess-changes.mjs context REPO | report REPO CANDIDATE.json. With --case cli-truncate-19 or --case pretty-bytes-88 use context REPO | opening REPO CANDIDATE.json');
  }
  const packet = await loadPacket(root, trial);
  if (action === 'context') {
    process.stdout.write(JSON.stringify(packet, null, 2) + '\n');
  } else {
    const assessment = readCandidate(await readInput(candidate), packet, { openingVersion: trial?.openingVersion });
    process.stdout.write(trial ? renderOpening(packet, assessment) : renderAssessment(packet, assessment));
  }
} catch (error) {
  process.stderr.write((error.code ? 'Assessment input could not be read.' : error.message) + '\n');
  process.exitCode = 2;
}
