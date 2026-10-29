import * as fs from 'node:fs/promises';
import path from 'node:path';

const failure = (error) => ({ state: error.code === 'ENOENT'
  ? 'absent'
  : ['EACCES', 'EPERM'].includes(error.code) ? 'denied' : 'unavailable', type: null });

async function component(root, name) {
  try {
    let count = 0;
    let alias = false;
    for await (const entry of await fs.opendir(root)) {
      if (++count > 4096) {
        return { state: 'unsupported', type: null };
      }
      if (entry.name.toLowerCase() === name.toLowerCase() && entry.name !== name) {
        alias = true;
      }
    }
    if (alias) {
      return { state: 'ambiguous', type: null };
    }
    const stat = await fs.lstat(path.join(root, name));
    return { state: 'present', type: stat.isSymbolicLink()
      ? 'symlink'
      : stat.isDirectory() ? 'directory' : stat.isFile() ? 'file' : 'special' };
  } catch (error) {
    return failure(error);
  }
}

export async function inspectDestination(root) {
  const parent = await component(root, '.wayline');
  let file = { state: 'unknown', type: null };
  let nestedRepository = null;
  if (parent.state === 'absent') {
    file = { state: 'absent', type: null };
    nestedRepository = false;
  } else if (parent.state === 'present' && parent.type === 'directory') {
    file = await component(path.join(root, '.wayline'), 'config.json');
    try {
      await fs.lstat(path.join(root, '.wayline/.git'));
      nestedRepository = true;
    } catch (error) {
      if (error.code === 'ENOENT') {
        try {
          // Bare repositories have no .git entry. Protect Git-like HEAD/objects
          // layouts without reading their configuration or object contents.
          await fs.lstat(path.join(root, '.wayline/HEAD'));
          await fs.lstat(path.join(root, '.wayline/objects'));
          nestedRepository = true;
        } catch (bareError) {
          if (bareError.code === 'ENOENT') {
            nestedRepository = false;
          }
        }
      }
    }
  }
  return { parent, file, nestedRepository };
}
