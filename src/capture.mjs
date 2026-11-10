import { performance } from 'node:perf_hooks';
import { inspectGit, inspectConfigurationOwnership, inspectConfigurationIgnore } from './git.mjs';
import { inspectDestination } from './destination.mjs';
import { createGitHubAdapter } from './github.mjs';
import { createRepositoryReader, knownPaths, pointersIn, rolesFor, workflowPaths } from './files.mjs';

function facts(collection, ownership, destination, ignore) {
  const { report, snapshot, workflowState, configurationText } = collection;
  return {
    version: 1,
    repository: report.inspection.repository,
    files: report.inspection.inventory,
    manifest: snapshot.files ?? [],
    discovery: { repository: snapshot.state, files: snapshot.filesState ?? 'unavailable', workflows: workflowState },
    configuration: { ...report.inspection.configuration, text: configurationText },
    ownership,
    destination,
    ignore,
  };
}

export async function captureRepositoryState(directory, {
  ownership = inspectConfigurationOwnership,
  destination = inspectDestination,
  ignore = inspectConfigurationIgnore,
  ...options
} = {}) {
  const started = performance.now();
  const first = await collectRepository(directory, options);
  const root = first.snapshot.root;
  const unavailable = { state: 'unavailable', entries: [] };
  const firstOwnership = root ? await ownership(root, { head: first.snapshot.head }) : { head: unavailable, index: unavailable };
  const firstDestination = root ? await destination(root) : null;
  const firstIgnore = root ? await ignore(root) : { state: 'unavailable' };
  const state = facts(first, firstOwnership, firstDestination, firstIgnore);
  let stable = false;
  if (root) {
    const second = await collectRepository(root, { ...options, github: createGitHubAdapter({ offline: true }) });
    const nextOwnership = await ownership(root, { head: second.snapshot.head });
    const nextDestination = await destination(root);
    const nextIgnore = await ignore(root);
    stable = JSON.stringify(state) === JSON.stringify(facts(second, nextOwnership, nextDestination, nextIgnore));
  }
  return {
    report: { ...first.report, metadata: { ...first.report.metadata, observedAt: new Date().toISOString(),
      elapsedMs: Math.round((performance.now() - started) * 100) / 100 } },
    state: { ...state, stable },
  };
}

export async function collectRepository(directory, {
  base,
  git = inspectGit,
  github = createGitHubAdapter(),
  readFile = createRepositoryReader(),
} = {}) {
  const started = performance.now();
  const diagnostics = [];
  let configurationText = null;
  let workflowState = 'unknown';
  const diagnostic = (code, state, message, file, severity = 'warning') => {
    diagnostics.push({ code, state, severity, ...(file ? { path: file } : {}), message });
  };
  const inspection = {
    mode: 'read-only',
    repository: null,
    configuration: { path: '.wayline/config.json', state: 'unknown', version: null },
    inventory: [], intentPointers: [],
    github: { state: 'not-requested', scope: 'repository-metadata', status: null },
    diagnostics,
    limitations: ['Working-tree inventory, not immutable source evidence.',
      'Nested submodule dirty state is not inspected; configured Git filters leave dirty state unknown.',
      'Control pointers only: requirements and enforcement are unknown.',
      'No check/review evidence, behavioural acceptance or GitHub write authority is assessed.'],
  };
  const snapshot = await git(directory, { base });
  if (snapshot.state !== 'available') {
    diagnostic('REPOSITORY_UNAVAILABLE', snapshot.state, 'Cannot locate/read a Git working tree. Nothing was initialised.', null, 'error');
  } else {
    inspection.repository = { root: snapshot.root, head: snapshot.head, branch: snapshot.branch,
      base: snapshot.base, dirty: snapshot.dirty, githubRepository: snapshot.repository };
    if (!snapshot.head) {
      diagnostic('HEAD_UNKNOWN', 'unknown', 'No committed HEAD could be resolved; an unborn branch or unreadable metadata is possible.');
    }
    if (!snapshot.base.commit) {
      diagnostic('BASE_UNKNOWN', 'unknown', 'Base commit is unavailable; provide an existing local ref with --base.');
    }
    if (snapshot.dirty) {
      diagnostic('WORKTREE_DIRTY', 'dirty', 'Inventory includes working-tree changes, not just committed content.');
    }
    if (snapshot.statusState !== 'available') {
      diagnostic('WORKTREE_STATE_UNKNOWN', snapshot.statusState, 'Dirty state could not be read.');
    }
    if (snapshot.filesState !== 'available') {
      diagnostic('FILE_DISCOVERY_INCOMPLETE', snapshot.filesState, 'Git file discovery failed; inventory is partial.', null, 'error');
    }
    const workflows = await workflowPaths(snapshot.root);
    workflowState = workflows.state;
    if (!['available', 'absent'].includes(workflows.state)) {
      diagnostic('WORKFLOW_DISCOVERY_INCOMPLETE', workflows.state, 'Workflow directory could not be safely listed.', '.github/workflows', 'error');
    }
    const discovered = new Set(snapshot.files);
    const paths = [...new Set([...snapshot.files, ...knownPaths, ...workflows.paths])].sort();
    for (const file of paths) {
      const roles = rolesFor(file);
      if (!roles.length) {
        continue;
      }
      const result = await readFile(snapshot.root, file);
      if (result.state === 'absent' && !discovered.has(file) && file !== '.wayline/config.json') {
        continue;
      }
      const entry = { path: file, roles, state: result.state, preserve: result.state !== 'absent' || discovered.has(file), sha256: result.sha256 ?? null };
      inspection.inventory.push(entry);
      if (result.state !== 'present') {
        diagnostic('FILE_NOT_INSPECTED', result.state, 'Control/configuration content was not inspected.', file,
          result.state === 'absent' ? 'info' : 'error');
      }
      if (roles.includes('wayline-config')) {
        configurationText = result.state === 'present' ? result.text : null;
        inspection.configuration.state = result.state;
        if (result.state === 'present') {
          try {
            const config = JSON.parse(result.text);
            if (!config || typeof config !== 'object' || Array.isArray(config) || !Number.isInteger(config.version)) {
              throw new Error('invalid');
            }
            inspection.configuration.version = config.version;
            if (config.version !== 1) {
              inspection.configuration.state = 'unsupported';
              diagnostic('CONFIG_VERSION_UNSUPPORTED', 'unsupported', 'Only Wayline configuration version 1 is recognised. No migration was attempted.', file, 'error');
            }
          } catch {
            inspection.configuration.state = 'invalid';
            diagnostic('CONFIG_INVALID', 'invalid', 'Expected a JSON object with integer version. Configuration was not interpreted.', file, 'error');
          }
        } else if (result.state === 'absent') {
          diagnostic('CONFIG_ABSENT', 'absent', 'No Wayline configuration; inspection does not require creating one.', file, 'info');
        }
      }
      if (result.state !== 'present') {
        continue;
      }
      if (roles.some((role) => ['guidance', 'intent'].includes(role))) {
        inspection.intentPointers.push(...pointersIn(result.text, file));
      }
      if (file === 'package.json') {
        try {
          const scripts = JSON.parse(result.text).scripts;
          entry.scriptNames = scripts && typeof scripts === 'object' && !Array.isArray(scripts) ? Object.keys(scripts).sort() : [];
        } catch {
          diagnostic('PACKAGE_INVALID', 'invalid', 'Package scripts could not be inventoried.', file, 'error');
        }
      }
    }
    if (!inspection.inventory.some((entry) => entry.roles.includes('guidance') && entry.state === 'present')) {
      diagnostic('GUIDANCE_UNKNOWN', 'unknown', 'No readable agent guidance discovered; repository authority rules are not established.');
    }
    if (!inspection.inventory.some((entry) => entry.roles.includes('workflow') && entry.state === 'present')) {
      diagnostic('CI_UNKNOWN', 'unknown', 'No readable CI workflow discovered; this does not establish that CI is absent or optional.');
    }
    if (snapshot.repository) {
      try {
        inspection.github = await github.inspectAccess(snapshot.repository);
      } catch {
        inspection.github = { state: 'unavailable', scope: 'repository-metadata', status: null };
      }
    } else {
      diagnostic('GITHUB_IDENTITY_UNKNOWN', 'unknown', 'Origin is absent or not a supported github.com repository; no GitHub request made.');
    }
    if (inspection.github.state !== 'accessible') {
      diagnostic('GITHUB_ACCESS_UNKNOWN', inspection.github.state, 'Repository metadata access was not established; check/review/settings access remains unknown.');
    }
  }
  inspection.intentPointers = [...new Map(inspection.intentPointers.map((pointer) => [JSON.stringify(pointer), pointer])).values()]
    .sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0);
  const report = { version: 1, inspection, metadata: { observedAt: new Date().toISOString(),
    elapsedMs: Math.round((performance.now() - started) * 100) / 100, modelCalls: 0, modelCost: 0 } };
  return { report, snapshot, workflowState, configurationText };
}
