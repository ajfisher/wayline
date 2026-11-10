# M1b deterministic configuration previews

M1b under [issue #4](https://github.com/ajfisher/wayline/issues/4) turns captured local facts into an exact preview. It performs no target writes, target scripts/tests, GitHub mutations, model calls or enforcement. M1c evidence observations, M1d Market Radar demonstration and apply remain deferred.

## Capture and compatibility

The internal collector retains bounded configuration text, control digests, Git/file-discovery facts and separate parent/destination filesystem and HEAD/index ownership observations. Inspection is projected from that same collection. The legacy `inspectRepository()` API and `scripts/inspect.mjs` report shape remain compatible; captured source bodies are not exported.

Capture compares a second local collection, destination and ownership observation against the first. Changed heads/manifests/digests/ownership/path types produce an unstable result, with no retry. GitHub metadata is probed at most once and excluded from local proposal identity. This is a bounded consistency check, not a transactional snapshot against hostile concurrent filesystem replacement. Existing read limits, safe Git command ownership and filter non-execution remain in force.

Planning requires complete local discovery, readable/fingerprintable discovered controls, known HEAD/index ownership and a stable safe destination. Parent symlinks, type/case conflicts (including deleted HEAD/index aliases), nested repositories, inaccessible paths and tracked/staged configuration deletions block creation. Bare Git-like HEAD/objects layouts are conservatively treated as nested-repository markers. Ownership collection scopes the index to `:(icase).wayline`. Because `ls-tree` does not support that pathspec, HEAD collection enumerates bounded root names before querying all exact case-equivalent namespaces. Modes, object IDs, conflict stages and deleted aliases remain protected; failed/truncated enumeration or lookup leaves ownership unavailable. Known file absence is a precondition, not an unreadable file or wildcard. Missing origin/base, unknown dirty state caused by filters, and missing/readable-unfamiliar CI do not independently block the inert addition. An unborn/unreadable HEAD cannot establish ownership and is blocked.

Capture also probes the exact `.wayline/config.json` destination with quiet `git check-ignore --no-index`, including repository, info/exclude and configured global excludes. Normal quiet exits 0/1 distinguish ignored/not-ignored, including effective negation. Warnings, errors, timeout/output-limit failure and unverified cleanup leave the result unknown. Effective status participates in both capture observations, the fingerprint and addition preconditions; ignore-file contents are not exported. An ignored or unknown destination yields no addition and an explicit prerequisite. Existing recognised configuration remains a preserved no-op even when ignored. No ignore rule is changed and no force-add is proposed.

## Fixed rule and proposal format

`reconcileRepository(state)` is pure. Its fixed configuration contract and planner version are both 1. The sole rule, `wayline.config.bootstrap.v1`, can emit one `add` targeting `.wayline/config.json` with exactly:

```json
{
  "version": 1
}
```

The content ends with LF. No existing path is replaced. A missing parent is recorded explicitly; this preview does not create it or grant a future writer permission to do so.

The version-1 proposal identifies contract/planner versions, `proposed`/`noop`/`blocked` status, a SHA-256 input fingerprint, input snapshot, operations, diagnostics, preservation constraints and prerequisites. Each operation includes exact content, rule/reason, fingerprint/snapshot, destination/ownership/control-file preconditions and preservation constraints. Preconditions bind this working-tree capture, including its local root, rather than claiming all facts belong to committed HEAD. A future writer must re-establish relevant facts and obtain separate authority; unknown values never mean permission to proceed.

Fingerprints use canonically ordered local facts and versions, including control/configuration hashes and discovery/destination/ownership states. The complete discovered manifest is represented by a digest, keeping unrelated source/data filenames out of the public proposal. Existing configuration text is never included in output. Observation times, elapsed durations and GitHub access responses are excluded from the fingerprint. Identical captured inputs produce byte-identical substantive proposals; different checkout roots are different inputs.

Recognised existing version-1 JSON is a no-op. Extra fields remain uninterpreted and confer no authority. Malformed JSON, unsupported versions and ambiguous duplicate top-level members are blocked and preserved. Recognition of a version envelope never establishes policy satisfaction or understands arbitrary configuration settings. No schema/plugin framework or full M0 record model is involved.

## Commands and output

The checked-in `bin/wayline.mjs` implements `init`, `plan` and `doctor`, with repository path (default current directory), `--base`, `--offline`, `--json` and `--help`. Unknown commands, write flags and excess arguments are rejected before collection. Direct Node invocation needs no installation; the package bin and npm script are conveniences, not automatic global setup.

The version-1 command report has command, inspection and metadata fields. `init`/`plan` include the same `proposal`; `doctor` includes a diagnostic-only `assessment`, omitting operations and the full input snapshot. Its `proposed` assessment status means a local bootstrap would be available, not that it emitted a change. Both renderers expose relevant diagnostics, prerequisites and preservation constraints. Human previews show exact new content, reasons and preconditions; repository-controlled terminal text is escaped. Existing file bodies and package command bodies stay private.

Exit 0 means a usable report/proposal or legitimate no-op without error diagnostics. Exit 1 means blocked reconciliation or error-severity inspection diagnostics; an unrelated inspection error can coexist with an independently safe proposal. Exit 2 means invalid invocation or unexpected failure. No exit code is a gate pass or merge grant. Metadata keeps observation times, collection duration and zero model calls/cost separate from proposal identity.

## Acceptance

Offline synthetic tests inspect the emitted operation, existing/ambiguous configurations, path/ownership conflicts, unreadable controls, stability and fingerprint sensitivity. CLI tests compare init/plan, diagnostic-only doctor, human/JSON views, parse-before-access behaviour, terminal escaping and read-only preservation, including symlink targets. Tests use the existing serial resource guard; the M0 research fixtures are not an M1b release gate.

Example: a committed synthetic repository with readable custom CI but no Wayline configuration produces `proposed`, one marker-file addition and preserved workflow hashes. CI semantics remain unassessed. The same repository with unreadable guidance instead produces `blocked`, no operations and a control-read prerequisite. All examples are previews; no target files are created.

Local architecture/engineering review identified deleted case aliases escaping exact Git ownership queries and bare nested repositories lacking a `.git` entry. Capture now retains case-equivalent ownership (including conflicted index stages) and protects bare-repository markers. Focused capture and emitted-operation regressions cover both. Review fixes belong to the capture layer; the pure reconciler fails closed on ambiguous ownership without changing the rule allowlist. QA also reviewed output parity, privacy, determinism and preservation. Current-head validation/review receipts are recorded in the stacked PRs.

## Planning performance and remaining boundary

`tests/planning-performance.test.mjs` is opt-in, offline and synthetic. Run it through the existing serial/resource guard:

```sh
WAYLINE_PLANNING_PERF=1 node scripts/test.mjs tests/planning-performance.test.mjs
```

It creates 30,000 unrelated real tracked files plus a few controls, measures the complete `runCommand(plan --json)` path (both capture passes, reconciliation and rendering), and asserts exact operations, repeatability and preserved index/config/status. Fixture setup/cleanup and Node startup are outside invocation timings. First/cold means the first planner invocation; OS caches are not flushed. Git command elapsed totals may overlap internally, so they are not wall time. Output volume below means retained stdout, excluding stderr and discarded chunks after the unchanged 2 MiB per-command combined-output limit.

Local observation on 1 November 2026, macOS arm64, Node 24 (single run, not a scalability guarantee):

| Synthetic case | First/cold | Warm | Git calls per invocation | Discovery stdout, both passes | Ownership stdout, both passes | Outcome |
| --- | --- | --- | --- | --- | --- | --- |
| 30,000 short unrelated paths | 161.67 ms | 164.79 / 165.98 ms | 24 | 1,500,556 bytes | 376 bytes | Exact marker proposal; identical substantive results |
| Same files with a longer directory name | 139.53 ms | 137.64 ms | 24 | 4,194,724 bytes retained from capped discovery | 506 bytes | Incomplete discovery; blocked, no operations |

The former whole-index/tree ownership queries would emit at least 2,250,000 / 2,340,000 bytes respectively for the short-path fixture, each already beyond the cap. Scoped ownership now uses six small Git calls across both passes and stays available in both cases. The passing opt-in test took 6.10 s including setup/cleanup, with peak monitored RSS 309,792 KiB; its owned process group exited empty. Measurements are observations of this fixture, not a verified-claim rate or target-repository benchmark.

**Remaining limit:** M1a full-manifest discovery is now the dominant output cost. It still enumerates every supported tracked/untracked path twice; the existing cap, command deadlines and filesystem-listing limits can make sufficiently large repositories unavailable. Capture never treats truncated discovery as complete or proposes an addition from it. This follow-up removes ownership amplification without narrowing control discovery or raising caps.

**Decision before claiming broader large-repository support:** retain the current bounded refusal for M1b (recommended), or approve a separate streaming-discovery design. A future stream could hash a complete manifest while retaining relevant names, reducing memory/output amplification while preserving supported coverage. It would still scan the full repository twice and need explicit total-work/entry/time limits, verified end-of-stream handling, compatibility and stability tests. Simply dropping unrelated paths, replacing the full-manifest fingerprint or accepting truncated output would change the current safety contract and is not implemented here.
