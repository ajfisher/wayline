import { execFileSync } from 'node:child_process';
import { accessSync, constants, readdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';

const root = realpathSync(new URL('..', import.meta.url));
// Ignore inherited repository context; retain explicit global-config isolation.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')
  || ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM'].includes(key)));
const git = (...args) => execFileSync('git', args, {
  cwd: root, env, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
}).trim();

try {
  if (realpathSync(git('rev-parse', '--show-toplevel')) !== root) {
    throw new Error('Run the hook installer from a Wayline checkout.');
  }
  if (git('worktree', 'list', '--porcelain').match(/^worktree /gm).length > 1) {
    throw new Error('Linked worktrees share configuration; integrate hooks manually.');
  }
  accessSync(resolve(root, '.githooks/pre-commit'), constants.X_OK);
  let existing;
  try {
    existing = git('config', '--get', 'core.hooksPath');
  } catch (error) {
    if (error.status !== 1) {
      throw error;
    }
  }
  if (existing === '.githooks') {
    console.log('Wayline hooks already enabled.');
  } else {
    if (existing !== undefined) {
      throw new Error('Existing core.hooksPath preserved; integrate .githooks/pre-commit manually.');
    }
    try {
      const hooks = readdirSync(resolve(root, git('rev-parse', '--git-path', 'hooks')));
      if (hooks.some((name) => !name.endsWith('.sample'))) {
        throw new Error('Existing Git hooks preserved; integrate .githooks/pre-commit manually.');
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
    git('config', '--local', 'core.hooksPath', '.githooks');
    console.log('Wayline hooks enabled for this checkout.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
