import { runReadCommand } from './process.mjs';
import { isSha1 } from './git.mjs';
import { readReviewConnection } from './github-review.mjs';

export const isGitHubId = (value) => Number.isSafeInteger(value) && value > 0;
const validRepository = (value) => typeof value === 'string' && value === value.trim()
  && /^[\w.-]+\/[\w.-]+$/.test(value) && value.split('/').every((part) => part !== '.' && part !== '..');

export function createGitHubAdapter({ run = runReadCommand, offline = false } = {}) {
  const env = { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1',
    GH_NO_EXTENSION_UPDATE_NOTIFIER: '1', GH_TELEMETRY: 'false' };
  async function request(args) {
    if (offline || !args) {
      return { state: offline ? 'not-requested' : 'unsupported', status: null };
    }
    const result = await run('gh', ['api', '--hostname', 'github.com', ...args], { env });
    const status = Number(/^HTTP\/[\d.]+[ \t]+(\d{3})\b/.exec(result.stdout)?.[1]) || null;
    const separator = /\r?\n\r?\n/.exec(result.stdout);
    if (result.ok && status === 200 && separator) {
      try {
        const body = JSON.parse(result.stdout.slice(separator.index + separator[0].length));
        const next = /^link:[^\r\n]*\brel="next"/im.test(result.stdout.slice(0, separator.index));
        return { state: 'available', status, body, next };
      } catch { /* Invalid or partial JSON is unavailable. */ }
    }
    const denied = status === 401 || status === 403 || (!status && result.state === 'denied');
    // A 404 may hide a private repository; it does not establish absence.
    return { state: denied ? 'denied' : 'unavailable', status };
  }
  const get = (path) => request(path ? ['--method', 'GET', '--include', path] : null);

  async function list(path, key, { perPage = 30, maxPages = 3 } = {}) {
    const rows = [];
    const seen = new Set();
    let total = null;
    for (let page = 1; page <= maxPages; page++) {
      // Do not follow links from the response. Only page the known endpoint.
      const result = await get(path ? `${path}${path.includes('?') ? '&' : '?'}per_page=${perPage}&page=${page}` : null);
      if (result.state !== 'available') {
        return { state: rows.length ? 'incomplete' : result.state, reason: result.state, status: result.status, rows };
      }
      const count = key ? result.body?.total_count : null;
      const items = key ? result.body?.[key] : result.body;
      total ??= count;
      if (!Array.isArray(items) || items.length > perPage || (result.next && !items.length)
        || (key && (!Number.isSafeInteger(count) || count < 0 || total !== count || rows.length + items.length > total))) {
        return { state: 'incomplete', reason: 'page-invalid', status: result.status, rows };
      }
      for (const item of items) {
        if (!isGitHubId(item?.id) || seen.has(item.id)) {
          return { state: 'incomplete', reason: 'identity-invalid-or-duplicate', status: result.status, rows };
        }
        seen.add(item.id);
      }
      rows.push(...items);
      if (!result.next) {
        const complete = !key || rows.length === total;
        return { state: complete ? 'complete' : 'incomplete', reason: complete ? null : 'page-missing', status: result.status, rows };
      }
      if (rows.length === total) {
        return { state: 'incomplete', reason: 'page-invalid', status: result.status, rows };
      }
    }
    return { state: 'incomplete', reason: 'page-limit', status: 200, rows };
  }

  return {
    async inspectAccess(repository) {
      const result = await get(validRepository(repository) ? `repos/${repository}` : null);
      const state = result.state === 'available'
        ? typeof result.body?.full_name === 'string' && result.body.full_name.toLowerCase() === repository.toLowerCase() ? 'accessible' : 'unavailable'
        : result.state;
      return { state, scope: 'repository-metadata', status: result.status };
    },
    pullRequest(repository, number) {
      return get(validRepository(repository) && isGitHubId(number) ? `repos/${repository}/pulls/${number}` : null);
    },
    checkRuns(repository, commit) {
      return list(validRepository(repository) && isSha1(commit)
        ? `repos/${repository}/commits/${commit}/check-runs?filter=all`
        : null, 'check_runs');
    },
    workflowRuns(repository, commit) {
      return list(validRepository(repository) && isSha1(commit)
        ? `repos/${repository}/actions/runs?head_sha=${commit}`
        : null, 'workflow_runs', { perPage: 8, maxPages: 1 });
    },
    workflowJobs(repository, runId) {
      return list(validRepository(repository) && isGitHubId(runId)
        ? `repos/${repository}/actions/runs/${runId}/jobs?filter=all`
        : null, 'jobs');
    },
    reviewComments(repository, number) {
      return list(validRepository(repository) && isGitHubId(number) ? `repos/${repository}/issues/${number}/comments` : null, null);
    },
    formalReviews(repository, pr) {
      return readReviewConnection(request, validRepository(repository) && isGitHubId(pr?.number) ? repository : null, pr, 'reviews');
    },
    reviewThreads(repository, pr) {
      return readReviewConnection(request, validRepository(repository) && isGitHubId(pr?.number) ? repository : null, pr, 'reviewThreads');
    },
  };
}
