import { spawn, execFileSync } from 'node:child_process';
import { openSync, writeFileSync, closeSync, unlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';

// One owned test process group; refuse to run without observability or a serialisation lock.
const lock = join(tmpdir(), `wayline-tests-${createHash('sha256').update(resolve('.')).digest('hex').slice(0, 16)}.lock`);
const ceilingKiB = 4 * 1024 * 1024;
function processes() {
  return execFileSync('ps', ['-axo', 'pid=,ppid=,pgid=,rss='], { encoding: 'utf8', timeout: 1000, maxBuffer: 1024 * 1024 }).trim().split('\n')
    .filter(Boolean).map((line) => {
      const [pid, ppid, pgid, rss] = line.trim().split(/\s+/).map(Number);
      return { pid, ppid, pgid, rss };
    });
}
let lockFd;
try {
  processes();
  lockFd = openSync(lock, 'wx');
  writeFileSync(lockFd, `${process.pid}\n`);
} catch {
  console.error(`Tests not started: process monitoring unavailable or workflow lock exists: ${lock}`);
  process.exit(1);
}
const args = process.argv.slice(2);
if (args.some((arg) => !/^--test-name-pattern=.+/.test(arg) && !/^tests\/[\w.-]+\.test\.mjs$/.test(arg))) {
  closeSync(lockFd);
  unlinkSync(lock);
  console.error('Use test file paths and/or --test-name-pattern=pattern; concurrency overrides are not supported.');
  process.exit(1);
}
const flags = args.filter((arg) => arg.startsWith('--'));
const files = args.filter((arg) => arg.startsWith('tests/'));
const selected = files.length ? files : readdirSync('tests').filter((file) => file.endsWith('.test.mjs')).sort().map((file) => `tests/${file}`);
const child = spawn(process.execPath, ['--max-old-space-size=2048', '--test', '--test-concurrency=1', '--test-timeout=10000', ...flags, ...selected],
  { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
console.error(`Owned test group ${child.pid}; RSS ceiling 4194304 KiB; files ${selected.join(', ')}.`);
const owned = new Set([child.pid]);
let lastProgress = Date.now();
let lastSample = { at: Date.now(), rss: 0 };
let peakKiB = 0;
let failure;
let exited = false;
let exitCode;
let killTimer;
const started = Date.now();
function stop(reason) {
  if (failure) {
    return;
  }
  failure = reason;
  console.error(`Resource guard: ${reason}; pgid=${child.pid}, peakRSS=${peakKiB} KiB`);
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch { /* Already exited. */ }
  killTimer = setTimeout(() => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch { /* Already exited. */ }
  }, 1000);
}
for (const [stream, output] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
  stream.on('data', (chunk) => {
    lastProgress = Date.now();
    if (!output.write(chunk)) {
      stream.pause();
      output.once('drain', () => stream.resume());
    }
  });
}
child.on('error', () => {
  stop('test worker could not start');
  exited = true;
  exitCode = 1;
});
child.on('exit', (code) => {
  exited = true;
  exitCode = code;
});
process.on('SIGINT', () => stop('interrupted'));
process.on('SIGTERM', () => stop('terminated'));
let cleanupDeadline;
const monitor = setInterval(() => {
  let all;
  try {
    all = processes();
  } catch {
    stop('process monitoring failed');
    cleanupDeadline ??= Date.now() + 5000;
    if (Date.now() >= cleanupDeadline) {
      clearInterval(monitor);
      clearTimeout(killTimer);
      console.error(`Cleanup could not be verified; retained lock ${lock}.`);
      process.exitCode = 1;
    }
    return;
  }
  // Include descendants even if a worker changes process groups.
  let added;
  do {
    added = false;
    for (const p of all) {
      if ((p.pgid === child.pid || owned.has(p.ppid)) && !owned.has(p.pid)) {
        owned.add(p.pid);
        added = true;
      }
    }
  } while (added);
  const remaining = all.filter((p) => owned.has(p.pid));
  const rss = remaining.reduce((sum, p) => sum + p.rss, 0) + (all.find((p) => p.pid === process.pid)?.rss ?? 0);
  const now = Date.now();
  peakKiB = Math.max(peakKiB, rss);
  if (rss > ceilingKiB) {
    stop(`RSS ceiling exceeded (${rss} KiB)`);
  }
  if (rss > 1024 * 1024 && rss - lastSample.rss > 256 * 1024 && now - lastSample.at < 1000) {
    stop('rapid RSS growth');
  }
  if (now - lastProgress > 15000 && !exited) {
    stop('focused tests made no progress for 15 seconds');
  }
  if (now - started > 120000 && !exited) {
    stop('test workflow exceeded two minutes');
  }
  lastSample = { at: now, rss };
  if (failure) {
    // Kill tracked descendants as well as the original process group.
    for (const p of remaining) {
      try {
        process.kill(p.pid, 'SIGKILL');
      } catch { /* Exited. */ }
    }
  }
  if (!exited) {
    return;
  }
  if (remaining.length) {
    stop('test worker exited with surviving descendants');
    cleanupDeadline ??= now + 5000;
    if (now < cleanupDeadline) {
      return;
    }
    console.error(`Cannot verify cleanup; retained lock ${lock}. Remaining PIDs: ${remaining.map((p) => p.pid).join(',')}`);
    clearInterval(monitor);
    clearTimeout(killTimer);
    process.exitCode = 1;
    return;
  }
  clearInterval(monitor);
  clearTimeout(killTimer);
  closeSync(lockFd);
  unlinkSync(lock);
  console.error(`Test group ${child.pid} exited and is empty; peak RSS ${peakKiB} KiB.`);
  process.exitCode = failure ? 1 : (exitCode ?? 1);
}, 250);
