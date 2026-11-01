import test from 'node:test';
import assert from 'node:assert/strict';
import { githubIdentity, inspectGit } from '../src/git.mjs';
import { createGitHubAdapter } from '../src/github.mjs';
import { createRepositoryReader } from '../src/files.mjs';
import { runReadCommand } from '../src/process.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { repository, write, git } from './helpers.mjs';

test('remote identity normalises supported GitHub transports without emitting credentials', () => {
  for (const remote of ['git@github.com:Example/Synthetic.git', 'https://token:secret@github.com/Example/Synthetic.git', 'ssh://git@github.com/Example/Synthetic']) {
    assert.equal(githubIdentity(remote), 'example/synthetic');
  }
  for (const remote of ['https://github.com.evil/example/repo', 'https://github.com:8443/example/repo', 'file:///tmp/repo', 'https://gitlab.com/example/repo', 'https://github.com/a/b?token=secret', 'https://github.com/../repo']) {
    assert.equal(githubIdentity(remote), null);
  }
});

test('Git reads disable fsmonitor, clear inherited Git context, and pass hostile refs as data', async () => {
  const calls = [];
  const old = process.env.GIT_WORK_TREE;
  process.env.GIT_WORK_TREE = '/not-the-target';
  try {
    const snapshot = await inspectGit('/synthetic/path', { base: '--bad-option', run: async (command, args, options) => {
      calls.push({ command, args, options });
      return { ok: true, stdout: args.includes('--show-toplevel') ? '/synthetic/path\n' : '', state: 'available' };
    } });
    assert.equal(snapshot.state, 'available');
    assert(calls.every(({ command, args, options }) => command === 'git' && args.includes('core.fsmonitor=false') && options.env.GIT_OPTIONAL_LOCKS === '0' && !('GIT_WORK_TREE' in options.env)));
    const base = calls.find(({ args }) => args.includes('--bad-option^{commit}'));
    assert(base.args.indexOf('--end-of-options') < base.args.indexOf('--bad-option^{commit}'));
  } finally {
    if (old === undefined) {
      delete process.env.GIT_WORK_TREE;
    } else {
      process.env.GIT_WORK_TREE = old;
    }
  }
});

test('uncertain filter discovery cannot authorise a Git status command', async () => {
  const snapshot = await inspectGit('/synthetic/path', { run: async (_command, args) => {
    if (args.includes('--show-toplevel')) {
      return { ok: true, stdout: '/synthetic/path\n', state: 'available' };
    }
    if (args.includes('--get-regexp')) {
      return { ok: false, stdout: '', exitCode: 1, cleanup: 'unknown', state: 'unavailable' };
    }
    assert(!args.includes('status'), 'unknown cleanup is not a successful empty filter query');
    return { ok: true, stdout: '', state: 'available' };
  } });
  assert.equal(snapshot.dirty, null);
  assert.equal(snapshot.statusState, 'unavailable');
});

for (const [status, ok, expected] of [[200, true, 'accessible'], [401, false, 'denied'], [403, false, 'denied'], [404, false, 'unavailable'], [500, false, 'unavailable']]) {
  test(`GitHub HTTP ${status} maps to ${expected} using only GET metadata`, async () => {
    const adapter = createGitHubAdapter({ run: async (command, args) => {
      assert.equal(command, 'gh');
      assert.deepEqual(args, ['api', '--hostname', 'github.com', '--method', 'GET', '--include', 'repos/example/synthetic']);
      return { ok, state: ok ? 'available' : 'unavailable', stdout: `HTTP/2.0 ${status} Status\r\nContent-Type: application/json\r\n\r\n{"full_name":"example/synthetic","private_body":"must not escape"}` };
    } });
    assert.deepEqual(await adapter.inspectAccess('example/synthetic'), { state: expected, scope: 'repository-metadata', status });
  });
}

test('GitHub invalid JSON, wrong repository and absent credentials are unavailable', async () => {
  for (const body of ['{broken', '{"full_name":"other/repo"}', 'null']) {
    const adapter = createGitHubAdapter({ run: async () => ({ ok: true, state: 'available', stdout: `HTTP/2.0 200 OK\n\n${body}` }) });
    assert.equal((await adapter.inspectAccess('example/synthetic')).state, 'unavailable');
  }
  const adapter = createGitHubAdapter({ run: async () => ({ ok: false, state: 'unavailable', stdout: '' }) });
  assert.equal((await adapter.inspectAccess('example/synthetic')).state, 'unavailable');
});

test('offline and unsupported identities never invoke GitHub', async () => {
  const run = () => assert.fail('must not run');
  assert.equal((await createGitHubAdapter({ offline: true, run }).inspectAccess('example/synthetic')).state, 'not-requested');
  assert.equal((await createGitHubAdapter({ run }).inspectAccess('https://evil.example/a')).state, 'unsupported');
});

test('reader distinguishes permission denial, non-file, path traversal and absent files', async (t) => {
  const denied = createRepositoryReader({ lstat: async () => {
    throw Object.assign(new Error(), { code: 'EACCES' });
  } });
  assert.deepEqual(await denied('/synthetic', 'AGENTS.md'), { state: 'denied' });
  const special = createRepositoryReader({ lstat: async () => ({ isSymbolicLink: () => false, isFile: () => false }), open: () => assert.fail('do not open FIFO/device') });
  assert.deepEqual(await special('/synthetic', 'AGENTS.md'), { state: 'unsupported' });
  for (const name of ['../AGENTS.md', '/AGENTS.md', 'a\\AGENTS.md', 'a//AGENTS.md']) {
    assert.deepEqual(await denied('/synthetic', name), { state: 'unsupported' });
  }
  const root = await repository(t);
  const reader = createRepositoryReader();
  assert.deepEqual(await reader(root, 'AGENTS.md'), { state: 'absent' });
  await write(root, 'AGENTS.md', 'x'.repeat(128 * 1024 + 1));
  assert.deepEqual(await reader(root, 'AGENTS.md'), { state: 'unsupported' });
});

test('missing executable failure is bounded and does not expose raw error text', async () => {
  const result = await runReadCommand('wayline-synthetic-command-that-does-not-exist', []);
  assert.deepEqual(Object.keys(result).sort(), ['cleanup', 'exitCode', 'ok', 'state', 'stdout']);
  assert.equal(result.ok, false);
  assert.equal(result.state, 'unavailable');
});

test('accepted nonzero exit codes still require normal completion and verified cleanup', async () => {
  const normal = await runReadCommand(process.execPath, ['-e', 'process.exit(1)'], { acceptedExitCodes: [0, 1] });
  assert.equal(normal.ok, true);
  assert.equal(normal.exitCode, 1);
  assert.equal(normal.cleanup, 'verified');
  const killed = await runReadCommand(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { acceptedExitCodes: [0, 1], timeoutMs: 100 });
  assert.equal(killed.ok, false);
  assert.equal(killed.cleanup, 'verified');
  const warning = await runReadCommand(process.execPath, ['-e', 'console.error("warning: ignore source unreadable"); process.exit(1)'],
    { acceptedExitCodes: [0, 1], rejectStderr: true });
  assert.equal(warning.ok, false);
  assert.equal(warning.cleanup, 'verified');
  assert(!JSON.stringify(warning).includes('ignore source unreadable'));
});

test('deadline terminates a TERM-ignoring command and verifies its group has exited', async () => {
  const result = await runReadCommand(process.execPath,
    ['-e', 'process.on("SIGTERM", () => {}); console.log(process.pid); setInterval(() => {}, 1000);'], { timeoutMs: 300 });
  assert.equal(result.ok, false);
  assert.equal(result.state, 'unavailable');
  assert.equal(result.cleanup, 'verified');
  const pid = Number(result.stdout.trim());
  assert(pid > 0);
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
});

test('owner interruption kills its detached command group', async (t) => {
  const root = await repository(t);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    const marker = join(root, `${signal}.pid`);
    const helper = `require('node:fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid)); process.on('SIGTERM',()=>{}); setInterval(()=>{},1000);`;
    const source = `import {runReadCommand} from ${JSON.stringify(new URL('../src/process.mjs', import.meta.url).href)}; await runReadCommand(process.execPath, ['-e', ${JSON.stringify(helper)}]);`;
    const owner = spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: 'ignore' });
    let pid;
    t.after(() => {
      owner.kill('SIGKILL');
      if (pid) {
        try {
          process.kill(-pid, 'SIGKILL');
        } catch { /* Exited. */ }
      }
    });
    const deadline = Date.now() + 2000;
    while (!pid && Date.now() < deadline) {
      try {
        pid = Number(await readFile(marker, 'utf8'));
      } catch {
        await delay(20);
      }
    }
    assert(pid > 0, 'helper started');
    const closed = once(owner, 'close');
    owner.kill(signal);
    await closed;
    let alive = true;
    for (let attempt = 0; attempt < 50 && alive; attempt++) {
      try {
        process.kill(pid, 0);
        await delay(20);
      } catch (error) {
        assert.equal(error.code, 'ESRCH');
        alive = false;
      }
    }
    assert.equal(alive, false, `${signal} must not orphan the helper`);
  }
});

test('local origin/HEAD is resolved without guessing a branch or contacting the remote', async (t) => {
  const root = await repository(t);
  git(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  const snapshot = await inspectGit(root);
  assert.equal(snapshot.base.commit, snapshot.head);
  assert.equal(snapshot.base.ref, 'refs/remotes/origin/HEAD');
});
