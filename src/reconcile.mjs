import { createHash } from 'node:crypto';

export const configurationContract = Object.freeze({
  version: 1,
  path: '.wayline/config.json',
  content: '{\n  "version": 1\n}\n',
  ruleId: 'wayline.config.bootstrap.v1',
});
export const plannerVersion = 1;

function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

function configurationStatus(text) {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Number.isInteger(value.version)) {
      return { state: 'invalid' };
    }
    // JSON.parse collapses duplicate members. Scan only top-level keys, after
    // syntax validation, so an ambiguous version cannot become recognised.
    let depth = 0;
    const keys = new Set();
    const colon = /\s*:/y;
    for (const match of text.matchAll(/"(?:\\.|[^"\\])*"|[{}[\]]/g)) {
      const token = match[0];
      if (token === '{' || token === '[') {
        depth++;
      } else if (token === '}' || token === ']') {
        depth--;
      } else if (depth === 1) {
        colon.lastIndex = match.index + token.length;
        if (colon.test(text)) {
          const key = JSON.parse(token);
          if (keys.has(key)) {
            return { state: 'ambiguous' };
          }
          keys.add(key);
        }
      }
    }
    return { state: value.version === configurationContract.version ? 'recognised' : 'unsupported', extraFields: keys.size > 1 };
  } catch {
    return { state: 'invalid' };
  }
}

export function reconcileRepository(state) {
  const snapshot = canonical({
    repository: state.repository,
    discovery: state.discovery,
    manifestSha256: createHash('sha256').update(JSON.stringify([...state.manifest].sort())).digest('hex'),
    files: [...state.files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
    configuration: { state: state.configuration.state, version: state.configuration.version,
      sha256: state.configuration.text === null ? null : createHash('sha256').update(state.configuration.text).digest('hex') },
    ownership: state.ownership,
    destination: state.destination,
    ignore: state.ignore ?? { state: 'unknown' },
    stable: state.stable,
  });
  const inputFingerprint = `sha256:${createHash('sha256').update(JSON.stringify(canonical({
    snapshot, contract: configurationContract, plannerVersion,
  }))).digest('hex')}`;
  const diagnostics = [];
  const prerequisites = [];
  const check = (condition, code, message, path) => {
    if (!condition) {
      diagnostics.push({ code, severity: 'error', state: 'unresolved', ...(path ? { path } : {}), message });
      prerequisites.push(code);
    }
  };
  check(state.version === 1, 'CAPTURE_VERSION_UNSUPPORTED', 'Captured-state version is not supported.');
  check(state.stable, 'SNAPSHOT_UNSTABLE', 'Relevant input changed during capture; run inspection again.');
  check(state.repository && state.discovery.repository === 'available'
    && state.discovery.files === 'available' && ['available', 'absent'].includes(state.discovery.workflows),
  'DISCOVERY_INCOMPLETE', 'Repository/control discovery is incomplete.');
  check(state.ownership.head.state === 'available' && state.ownership.index.state === 'available',
    'OWNERSHIP_UNKNOWN', 'HEAD/index ownership could not be established.');
  const destination = state.destination;
  check(destination && (destination.parent.state === 'absent'
    || (destination.parent.state === 'present' && destination.parent.type === 'directory'))
  && ['present', 'absent'].includes(destination.file.state)
  && (destination.file.state === 'absent' || destination.file.type === 'file')
  && destination.nestedRepository === false,
  'DESTINATION_UNSAFE', 'Destination is conflicting, ambiguous, inaccessible or inside another repository.', configurationContract.path);
  const owned = [...state.ownership.head.entries, ...state.ownership.index.entries];
  check(!owned.some((entry) => entry.path === '.wayline'), 'DESTINATION_OWNERSHIP_CONFLICT',
    'The parent path is owned as a file or Git link.', '.wayline');
  for (const file of snapshot.files) {
    check(file.state === 'absent' || (file.state === 'present' && /^[a-f0-9]{64}$/.test(file.sha256 ?? '')),
      'CONTROL_NOT_FINGERPRINTED', 'A discovered control could not be read/fingerprinted; it remains protected.', file.path);
  }
  const absent = state.configuration.state === 'absent';
  check(state.configuration.text === null || snapshot.configuration.sha256 === snapshot.files.find((file) => file.path === configurationContract.path)?.sha256,
    'CONFIG_DIGEST_MISMATCH', 'Captured configuration bytes and fingerprint disagree.', configurationContract.path);
  check(absent === (destination?.file.state === 'absent'), 'CONFIG_STATE_CONFLICT', 'Configuration and destination observations disagree.', configurationContract.path);
  if (absent) {
    check(snapshot.ignore.state === 'not-ignored', snapshot.ignore.state === 'ignored' ? 'CONFIG_IGNORED' : 'CONFIG_IGNORE_UNKNOWN',
      snapshot.ignore.state === 'ignored'
        ? 'Git ignores the configuration destination; review effective ignore rules before proposing an addition.'
        : 'Effective ignore status of the configuration destination could not be established.', configurationContract.path);
    check(!owned.some((entry) => entry.path === configurationContract.path || entry.path.startsWith(`${configurationContract.path}/`)),
      'CONFIG_TRACKED_DELETION', 'An owned configuration path is missing; do not restore it as a first-time addition.', configurationContract.path);
  } else {
    const config = state.configuration.text === null ? { state: 'unavailable' } : configurationStatus(state.configuration.text);
    check(config.state === 'recognised', `CONFIG_${config.state.toUpperCase()}`, 'Existing configuration is not a recognised unambiguous version-1 envelope; preserve it unchanged.', configurationContract.path);
    if (config.extraFields) {
      diagnostics.push({ code: 'CONFIG_FIELDS_UNINTERPRETED', state: 'unknown', severity: 'warning', path: configurationContract.path,
        message: 'Additional configuration fields are preserved but not interpreted or granted authority.' });
    }
  }
  const preservationConstraints = [
    'Add only the allowlisted Wayline marker; preserve all existing paths and controls.',
    'Control semantics, enforcement and behavioural correctness remain unassessed.',
    'Fingerprints describe captured preconditions; unknown values are not wildcards or apply authority.',
    'Preview only: no target writes, scripts, GitHub mutations, enforcement or model calls.',
  ];
  const blocked = diagnostics.some((item) => item.severity === 'error');
  const operations = blocked || !absent
    ? []
    : [{
        type: 'add', path: configurationContract.path, content: configurationContract.content,
        ruleId: configurationContract.ruleId,
        reason: 'Add the inert Wayline version marker without changing existing controls.',
        inputFingerprint,
        inputSnapshot: snapshot.repository,
        preconditions: { destination: snapshot.destination, ownership: snapshot.ownership, ignore: snapshot.ignore, files: snapshot.files, discovery: snapshot.discovery, manifestSha256: snapshot.manifestSha256 },
        preservationConstraints, prerequisites: [],
      }];
  return { version: 1, contractVersion: configurationContract.version, plannerVersion,
    status: blocked ? 'blocked' : absent ? 'proposed' : 'noop', inputFingerprint,
    inputSnapshot: snapshot, operations, diagnostics, preservationConstraints,
    prerequisites: [...new Set(prerequisites)],
  };
}
