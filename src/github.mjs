import { runReadCommand } from './process.mjs';

export function createGitHubAdapter({ run = runReadCommand, offline = false } = {}) {
  return {
    async inspectAccess(repository) {
      if (offline) {
        return { state: 'not-requested', scope: 'repository-metadata', status: null };
      }
      if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
        return { state: 'unsupported', scope: 'repository-metadata', status: null };
      }
      const result = await run('gh', ['api', '--hostname', 'github.com', '--method', 'GET', '--include', `repos/${repository}`]);
      const status = Number(/^HTTP\/[\d.]+\s+(\d{3})/m.exec(result.stdout)?.[1]) || null;
      let state = status === 401 || status === 403 ? 'denied' : 'unavailable';
      if (result.ok && status === 200) {
        try {
          const body = JSON.parse(result.stdout.slice(result.stdout.indexOf('\r\n\r\n') >= 0
            ? result.stdout.indexOf('\r\n\r\n') + 4
            : result.stdout.indexOf('\n\n') + 2));
          if (body.full_name?.toLowerCase() === repository.toLowerCase()) {
            state = 'accessible';
          }
        } catch { /* Invalid/mismatched metadata is unavailable, never an empty healthy repo. */ }
      } else if (!status && result.state === 'denied') {
        state = 'denied';
      }
      // A 404 may hide a private repository; it cannot establish absence or lack of controls.
      return { state, scope: 'repository-metadata', status };
    },
  };
}
