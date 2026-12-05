import { lstat, open } from 'node:fs/promises';
import { constants } from 'node:fs';

// Inputs are local reviewer-selected files. Bound reads even if one grows after stat.
export async function readInput(path) {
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
