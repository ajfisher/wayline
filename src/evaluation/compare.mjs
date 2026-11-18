import { createHash } from 'node:crypto';
import { readChangedPaths, resolveRanges, sourceRange, validPath, validRange } from './sources.mjs';

const kinds = ['behaviour', 'contract', 'assumption', 'invariant', 'authority', 'operation', 'routine', 'unclassified'];
const dispositions = ['matched', 'invented', 'routine', 'valid-unlabelled', 'uncertain'];
const coverageStates = ['assessed', 'unclassified', 'omitted'];
const text = (value) => typeof value === 'string' && value.length <= 4000 && Boolean(value.trim());
const id = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function requireInput(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function document(bytes, name) {
  try {
    const value = JSON.parse(decoder.decode(bytes));
    if (value?.version === 1) {
      return value;
    }
  } catch { /* Report a bounded error without echoing input. */ }
  throw new Error(`Expected version 1 JSON for ${name}.`);
}

function index(items, key, limit, valid, name) {
  requireInput(Array.isArray(items) && items.length <= limit, `Invalid or oversized ${name} list.`);
  const indexed = new Map();
  for (const item of items) {
    requireInput(item && valid(item) && !indexed.has(item[key]), `Invalid or duplicate entry in ${name}.`);
    indexed.set(item[key], item);
  }
  return indexed;
}

function changeRecords(input, lineCount, isReference) {
  const name = isReference ? 'reference changes' : 'candidate changes';
  const records = index(input.changes, 'id', 100, (change) => id(change.id) && kinds.includes(change.kind)
    && text(change.consequence) && Array.isArray(change.sources) && change.sources.length <= 8, name);
  return Array.from(records.values(), ({ id, kind, consequence, judgement, intentLines, sources }) => {
    const ranges = sources.map(sourceRange);
    if (isReference) {
      requireInput(['settled', 'uncertain', 'disputed'].includes(judgement)
        && Array.isArray(intentLines) && intentLines.length && new Set(intentLines).size === intentLines.length
        && intentLines.every((line) => Number.isSafeInteger(line) && line > 0 && line <= lineCount)
        && ranges.length && ranges.every(validRange),
      `Reference ${id} requires a judgement, intent lines and committed source ranges.`);
    }
    return { id, kind, consequence, ...(isReference ? { judgement, intentLines } : {}), sources: ranges };
  });
}

function coverage(paths, reported = [], name) {
  const indexed = index(reported, 'path', paths.length, (item) => paths.includes(item.path)
    && coverageStates.includes(item.state) && ((item.state === 'assessed' && item.note === undefined) || text(item.note)), name);
  const entries = paths.map((path) => {
    const item = indexed.get(path);
    return { path, state: item?.state ?? 'unreported', note: item?.note ?? null };
  });
  return { totalPaths: paths.length, counts: counts(entries, 'state', [...coverageStates, 'unreported']), paths: entries };
}

function counts(items, key, states) {
  return Object.fromEntries(states.map((state) => [state, items.filter((item) => item[key] === state).length]));
}

function readVerdicts(adjudication, labels, claims) {
  const byLabel = new Map(labels.map((label) => [label.id, label]));
  const byClaim = new Map(claims.map((claim) => [claim.id, claim]));
  const verdicts = index(adjudication.verdicts, 'claim', claims.length, (item) => byClaim.has(item.claim)
    && dispositions.includes(item.outcome) && (item.label === undefined || byLabel.has(item.label))
    && ((item.outcome === 'matched' && item.note === undefined) || text(item.note)), 'adjudication verdicts');
  requireInput(typeof adjudication.complete === 'boolean' && (!adjudication.complete || verdicts.size === claims.length),
    'A complete adjudication requires a verdict for every candidate change.');
  for (const item of verdicts.values()) {
    const label = byLabel.get(item.label);
    let eligible = !label;
    if (item.outcome === 'matched') {
      eligible = label?.judgement === 'settled' && isMaterial(label);
    } else if (item.outcome === 'routine' && label) {
      eligible = label.kind === 'routine';
    }
    requireInput(eligible, `Invalid reference relation for claim ${item.claim}.`);
    const possibleLabels = item.possibleLabels ?? [];
    requireInput(item.possibleLabels === undefined || (item.outcome === 'uncertain' && !label && Array.isArray(item.possibleLabels)
      && possibleLabels.length <= labels.length && new Set(possibleLabels).size === possibleLabels.length
      && possibleLabels.every((id) => byLabel.has(id))), `Invalid possible reference labels for claim ${item.claim}.`);
    const sources = byClaim.get(item.claim).sources;
    const evidence = index(item.evidence ?? [], 'source', sources.length, (entry) => Number.isSafeInteger(entry.source)
      && entry.source > 0 && entry.source <= sources.length
      && ['supports', 'irrelevant', 'contradicts'].includes(entry.outcome)
      && (entry.note === undefined || text(entry.note)), `evidence verdicts for ${item.claim}`);
    verdicts.set(item.claim, { ...item, evidence, possibleLabels });
  }
  return verdicts;
}

const isMaterial = ({ kind }) => kind !== 'routine' && kind !== 'unclassified';

function scoreClaims(claims, labels, verdicts, resolve) {
  const kindsById = new Map(labels.map((label) => [label.id, label.kind]));
  return claims.map((claim) => {
    const verdict = verdicts.get(claim.id);
    const sources = claim.sources.map((range, index) => {
      const evidence = verdict?.evidence.get(index + 1);
      return { ...resolve(range), correspondence: evidence?.outcome ?? 'unjudged', note: evidence?.note ?? null };
    });
    const supporting = sources.filter((source) => source.correspondence === 'supports');
    return { ...claim, sources, outcome: verdict?.outcome ?? 'pending', label: verdict?.label ?? null, note: verdict?.note ?? null,
      ...(verdict?.outcome === 'uncertain' ? { possibleLabels: verdict.possibleLabels } : {}),
      categoryDisagreement: verdict?.label !== undefined && ['matched', 'routine'].includes(verdict.outcome)
        && kindsById.get(verdict.label) !== claim.kind,
      sourceSupported: verdict?.outcome === 'matched' && supporting.length > 0
        && supporting.every((source) => source.state === 'verified')
        && !sources.some((source) => source.correspondence === 'contradicts') };
  });
}

function scoreLabels(labels, claims, scoring, complete, resolve) {
  const uncertain = claims.filter((claim) => claim.outcome === 'uncertain');
  const hasUnscopedUncertainty = uncertain.some((claim) => !claim.possibleLabels.length);
  return labels.map((label) => {
    const sources = label.sources.map(resolve);
    const matches = claims.filter((claim) => claim.outcome === 'matched' && claim.label === label.id);
    const possiblyMatched = hasUnscopedUncertainty || uncertain.some((claim) => claim.possibleLabels.includes(label.id));
    let state = label.judgement === 'settled' ? label.kind : label.judgement;
    if (label.judgement === 'settled' && isMaterial(label)) {
      if (!scoring) {
        state = 'draft';
      } else if (sources.some((source) => source.state !== 'verified')) {
        state = 'reference-unverified';
      } else {
        state = matches.length ? 'matched' : complete && !possiblyMatched ? 'missed' : 'pending';
      }
    }
    return { ...label, sources, state, matchedBy: matches.map((claim) => claim.id),
      sourceSupported: state === 'matched' && matches.some((claim) => claim.sourceSupported) };
  });
}

// Files are independent inputs. A verdict file binds the exact pre-adjudication bytes.
export async function evaluateChanges(root, comparison, { caseBytes, intentBytes, referenceBytes, candidateBytes, adjudicationBytes }) {
  const fixture = document(caseBytes, 'case manifest');
  requireInput(id(comparison) && fixture.comparisons && Object.hasOwn(fixture.comparisons, comparison)
    && fixture.comparisons[comparison], 'Unknown case comparison.');
  const { base, head, changedPaths } = fixture.comparisons[comparison];
  requireInput(id(fixture.id) && text(fixture.repository) && fixture.referenceVersion === 1 && digest(intentBytes) === fixture.intent?.bodySha256
    && Array.isArray(changedPaths) && changedPaths.length <= 400 && changedPaths.every(validPath)
    && new Set(changedPaths).size === changedPaths.length, 'Invalid case manifest, intent snapshot or path inventory.');
  const caseSha256 = digest(caseBytes);
  const paths = [...changedPaths].sort();
  const reference = document(referenceBytes, 'reference labels');
  const candidate = document(candidateBytes, 'candidate assessment');
  for (const input of [reference, candidate]) {
    requireInput(input.caseSha256 === caseSha256 && input.comparison === comparison, 'Inputs must bind the exact case and comparison.');
  }
  const approved = reference.status === 'approved';
  const scoring = approved || reference.status === 'synthetic';
  requireInput((scoring && text(reference.reviewer)) || reference.status === 'draft',
    'Expected an approved, synthetic or draft reference. Scoring inputs require a named reviewer.');
  const { noMaterialChanges = false } = reference;
  requireInput(typeof noMaterialChanges === 'boolean', 'Reference noMaterialChanges must be a boolean.');
  const noMaterialChangesAcknowledged = approved && noMaterialChanges;
  const referenceSha256 = digest(referenceBytes);
  const candidateSha256 = digest(candidateBytes);
  const intent = decoder.decode(intentBytes);
  const labels = changeRecords(reference, intent.split('\n').length - Number(!intent || intent.endsWith('\n')), true);
  const claims = changeRecords(candidate, 0, false);
  const referenceCoverage = coverage(paths, reference.coverage, 'reference coverage');
  const candidateCoverage = coverage(paths, candidate.coverage, 'candidate coverage');
  if (approved) {
    const { unreported, unclassified, omitted } = referenceCoverage.counts;
    requireInput(labels.length > 0 || unreported < paths.length || noMaterialChangesAcknowledged,
      'An approved reference needs labels, declared coverage or noMaterialChanges: true.');
    requireInput(!noMaterialChangesAcknowledged || (unclassified === 0 && omitted === 0
      && labels.every((label) => label.kind === 'routine' && label.judgement === 'settled')),
    'noMaterialChanges: true conflicts with material or unresolved labels or declared coverage gaps.');
  }
  let complete = false;
  let verdicts = new Map();
  if (adjudicationBytes) {
    const adjudication = document(adjudicationBytes, 'adjudication');
    requireInput(scoring && text(adjudication.reviewer) && adjudication.referenceSha256 === referenceSha256
      && adjudication.candidateSha256 === candidateSha256, 'Adjudication must bind the exact scoring reference and candidate.');
    verdicts = readVerdicts(adjudication, labels, claims);
    complete = adjudication.complete;
  }
  const replayed = await readChangedPaths(root, base, head);
  requireInput(JSON.stringify(replayed) === JSON.stringify(paths), 'Changed paths differ from the frozen comparison.');
  const resolve = await resolveRanges(root, { repository: fixture.repository, base, head },
    [...labels, ...claims].flatMap((change) => change.sources));
  const scoredClaims = scoreClaims(claims, labels, verdicts, resolve);
  const scoredLabels = scoreLabels(labels, scoredClaims, scoring, complete, resolve);
  const outcomes = counts(scoredClaims, 'outcome', [...dispositions, 'pending']);
  const materialCounts = counts(scoredLabels, 'state', ['matched', 'missed', 'pending']);
  const unverified = scoredLabels.filter((item) => item.state === 'reference-unverified').length;
  const total = materialCounts.matched + materialCounts.missed + materialCounts.pending + unverified;
  const material = scoring && (!approved || total > 0 || noMaterialChangesAcknowledged)
    ? { total, ...materialCounts, unverified,
        sourceSupported: scoredLabels.filter((item) => item.sourceSupported).length }
    : null;
  return {
    version: 1,
    scope: { case: fixture.id, comparison, repository: fixture.repository, base, head, caseSha256 },
    inputs: { referenceSha256, candidateSha256, adjudicationSha256: adjudicationBytes ? digest(adjudicationBytes) : null },
    adjudication: adjudicationBytes ? complete ? 'complete' : 'partial' : 'not-supplied',
    reference: { status: reference.status, noMaterialChangesAcknowledged, coverage: referenceCoverage, changes: scoredLabels, material },
    candidate: {
      coverage: candidateCoverage, changes: scoredClaims, totalClaims: scoredClaims.length,
      outcomes,
      sourceIssues: {
        noSource: scoredClaims.filter((claim) => !claim.sources.length).length,
        unsupported: scoredClaims.filter((claim) => claim.sources.some((source) => source.state === 'unsupported')).length,
        unavailable: scoredClaims.filter((claim) => claim.sources.some((source) => source.state === 'unavailable')).length,
        unjudged: scoredClaims.filter((claim) => claim.sources.some((source) => source.state === 'verified'
          && source.correspondence === 'unjudged')).length,
        irrelevantOrContradicting: scoredClaims.filter((claim) =>
          claim.sources.some((source) => ['irrelevant', 'contradicts'].includes(source.correspondence))).length,
      },
    },
  };
}
