import { lstat, open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join } from 'node:path';
import { evaluateChanges } from '../src/evaluation/compare.mjs';

// Inputs are local reviewer-selected files. Bound reads even if one grows after stat.
async function readInput(path) {
  const limit = 1024 * 1024;
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > limit) {
    throw new Error('Evaluation inputs must be regular files of at most 1 MiB.');
  }
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.size > limit) {
      throw new Error('Evaluation inputs must be regular files of at most 1 MiB.');
    }
    const buffer = Buffer.alloc(limit + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) {
        break;
      }
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (offset !== opened.size || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || offset > limit) {
      throw new Error('Evaluation input changed during the read or exceeded the size limit.');
    }
    return buffer.subarray(0, offset);
  } finally {
    await handle.close();
  }
}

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
