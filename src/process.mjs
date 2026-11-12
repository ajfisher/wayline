import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const ownedGroups = new Set();
function killOwned() {
  for (const pid of ownedGroups) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch { /* Already exited. */ }
  }
}
function interrupt() {
  killOwned();
  process.exit(130);
}
function terminate() {
  killOwned();
  process.exit(143);
}
function own(pid) {
  if (!pid) {
    return;
  }
  if (!ownedGroups.size) {
    process.once('exit', killOwned);
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
  }
  ownedGroups.add(pid);
}
function release(pid) {
  ownedGroups.delete(pid);
  if (!ownedGroups.size) {
    process.removeListener('exit', killOwned);
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', terminate);
  }
}

// Trusted adapters select executables/arguments; no shell and no target scripts.
// spawn is intentional: execFile does not forward detached to its internal spawn.
export function runReadCommand(command, args, { cwd, env = process.env, timeoutMs = 5_000, acceptedExitCodes = [0], rejectStderr = false, rawOutput = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    own(child.pid);
    const stdout = [];
    let stderr = '';
    let bytes = 0;
    let failed = false;
    let denied = false;
    const groupExists = () => {
      if (!child.pid) {
        return false;
      }
      try {
        process.kill(-child.pid, 0);
        return true;
      } catch (error) {
        return error.code !== 'ESRCH';
      }
    };
    const kill = () => {
      if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch { /* Group already exited. */ }
      }
    };
    const timer = setTimeout(() => {
      failed = true;
      kill();
    }, timeoutMs);
    for (const [stream, isOutput] of [[child.stdout, true], [child.stderr, false]]) {
      stream.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 2 * 1024 * 1024) {
          failed = true;
          kill();
          return;
        }
        if (isOutput) {
          stdout.push(chunk);
        } else if (stderr.length < 8192) {
          stderr += chunk.toString('utf8');
        }
      });
    }
    child.on('error', (error) => {
      failed = true;
      denied = error.code === 'EACCES';
    });
    // close follows actual exit and stream closure, including failed spawns.
    child.on('close', async (code) => {
      clearTimeout(timer);
      const survivors = groupExists();
      if (survivors) {
        kill();
      }
      const deadline = Date.now() + 1000;
      while (groupExists() && Date.now() < deadline) {
        await delay(20);
      }
      const cleanup = groupExists() ? 'unknown' : 'verified';
      if (cleanup === 'verified') {
        release(child.pid);
      }
      const ok = acceptedExitCodes.includes(code) && !failed && !survivors && cleanup === 'verified' && (!rejectStderr || !stderr);
      const output = Buffer.concat(stdout);
      resolve({ ok, stdout: rawOutput ? output : output.toString('utf8'), exitCode: code, cleanup,
        // Never export stderr: it can contain credentials or private response bodies.
        state: ok ? 'available' : denied || /permission denied/i.test(stderr) ? 'denied' : 'unavailable' });
    });
  });
}
