import * as fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const MAX_BYTES = 128 * 1024;
export const knownPaths = ['AGENTS.md', 'CLAUDE.md', 'README.md', 'Makefile', 'package.json',
  '.wayline/config.json', '.github/review-policy.yml', '.github/review-policy.yaml', 'docs/intent.md'];

export function rolesFor(file) {
  const roles = [];
  if (/(^|\/)(AGENTS|CLAUDE)\.md$/.test(file)) {
    roles.push('guidance');
  }
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file) || ['.gitlab-ci.yml', 'Jenkinsfile', '.circleci/config.yml', 'azure-pipelines.yml'].includes(file)) {
    roles.push('workflow');
  }
  if (/(^|[-_/])qa(?=[-_./]|$)/i.test(file)) {
    roles.push('qa');
  }
  if (/(^|[-_/])(?:policy|policies)(?=[-_./]|$)/i.test(file) || /review-policy\.ya?ml$/.test(file)) {
    roles.push('policy');
  }
  if (/^docs\/.*(?:intent|spec|requirement|design|contract|invariant|review)/i.test(file) || file === 'README.md') {
    roles.push('intent');
  }
  if (file === 'package.json' || file === 'Makefile') {
    roles.push('quality-tooling');
  }
  if (file === '.wayline/config.json') {
    roles.push('wayline-config');
  }
  return roles;
}

export function createRepositoryReader(io = fs) {
  return async (root, file) => {
    if (path.isAbsolute(file) || file.includes('\\') || file.split('/').some((part) => !part || part === '.' || part === '..')) {
      return { state: 'unsupported' };
    }
    let handle;
    try {
      let current = root;
      const segments = file.split('/');
      for (const [index, segment] of segments.entries()) {
        current = path.join(current, segment);
        const stat = await io.lstat(current);
        if (stat.isSymbolicLink() || (index === segments.length - 1 ? !stat.isFile() : !stat.isDirectory())) {
          return { state: 'unsupported' };
        }
      }
      handle = await io.open(current, constants.O_RDONLY | constants.O_NOFOLLOW);
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > MAX_BYTES) {
        return { state: 'unsupported' };
      }
      // Bounded even if the file grows after stat; do not load arbitrary target data.
      const buffer = Buffer.alloc(MAX_BYTES + 1);
      let offset = 0;
      while (offset < buffer.length) {
        const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
        if (!bytesRead) {
          break;
        }
        offset += bytesRead;
      }
      if (offset > MAX_BYTES) {
        return { state: 'unsupported' };
      }
      const after = await handle.stat();
      if (offset !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs) {
        return { state: 'unavailable' };
      }
      const content = buffer.subarray(0, offset);
      return { state: 'present', text: content.toString('utf8'), sha256: createHash('sha256').update(content).digest('hex') };
    } catch (error) {
      return { state: error.code === 'ENOENT' || error.code === 'ENOTDIR'
        ? 'absent'
        : error.code === 'EACCES' || error.code === 'EPERM' ? 'denied' : 'unavailable' };
    } finally {
      await handle?.close();
    }
  };
}

export async function workflowPaths(root) {
  try {
    if ((await fs.lstat(path.join(root, '.github'))).isSymbolicLink()
      || (await fs.lstat(path.join(root, '.github/workflows'))).isSymbolicLink()) {
      return { paths: [], state: 'unsupported' };
    }
    return { paths: (await fs.readdir(path.join(root, '.github/workflows'))).map((name) => `.github/workflows/${name}`), state: 'available' };
  } catch (error) {
    return { paths: [], state: error.code === 'ENOENT'
      ? 'absent'
      : error.code === 'EACCES' || error.code === 'EPERM' ? 'denied' : 'unavailable' };
  }
}

export function pointersIn(text, source) {
  const pointers = [];
  for (const match of text.matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+\b/g)) {
    pointers.push({ source, kind: 'github-work-item', target: match[0] });
  }
  for (const match of text.matchAll(/\]\(([^\s)#?]+\.md)(?:#[^\s)]*)?\)/g)) {
    if (match[1].includes(':') || match[1].startsWith('/')) {
      continue;
    }
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(source), match[1]));
    if (!target.startsWith('../')) {
      pointers.push({ source, kind: 'document', target });
    }
  }
  return pointers;
}
