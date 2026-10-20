# M0 evaluation and M1 proof plan

Status: **proposed tests and acceptance criteria**. M0 validates documentation and fixture integrity only. No CLI, gate, resolver, semantic extractor or remediation runner is implemented or claimed to pass these future behavioural tests.

## M0 acceptance and evidence

| Issue #1 acceptance | Deliverable and concrete check |
| --- | --- |
| Compare actual gate implementations with immutable provenance | Extraction map P/K/E/G/W/T/D links, classified comparison and named source assertions. Verify paths exist at pinned SHAs; keep current-main resolution separate. Source tests inspected, not run. |
| Define minimal records without conflating authority | v0 proposal core-record table, separate risk/attention/authority, concurrent review/CI and raw gate assessment. Every recommendation is proposed or an explicit decision. |
| Specify machine-resolvable evidence and stale/unavailable states | Evidence grammar; evidence-adversarial cases assert independent axes and prohibit prose PASS as proof. |
| Cumulative stack case | timesheets-stack: nine real source PR snapshots, two synthetic implementation slices. Cumulative change IDs include the first slice while final-PR IDs do not. Unknown evidence and pending domain decision remain visible. |
| Iterative refinement case | 3fc-refinement: stale observations, revised semantic-change identity and new change after checkpoint; current review with open finding is blocked and not converged. |
| Bounded remediation case | market-radar-bounded: four synthetic items, two successes and two incomplete, attempt and cost accounting, no unauthorised third attempt/provider change. |
| Detect incorrect claims, omissions, mismatch and unsupported confidence | evidence-adversarial plus gate-refresh: valid-but-irrelevant evidence, invented test, wrong head, missing access, unclassified region and model-only claim support. |
| No production code, confidential exports or cross-repo changes | Final changed-file inventory consists of Markdown and synthetic JSON only; inspect diff for source copying, real partner/prospect data, private logs, credentials and executable workflows. |
| Reviewable PR with human decisions | One issue-linked PR; explicit D-01–D-08 decisions. Independent QA/architecture/engineering reviews and completed current-head GitHub Codex review, with findings dispositioned. AJ retains final decision. |

## Fixture execution contract to implement later

Load each fixture offline and reject unsupported fixture versions. Check unique IDs, reference integrity, valid exact source SHAs and expected case counts before evaluating behaviour. The synthetic store is the only source available to the harness; real `source_refs` are provenance, not runtime test inputs. Never contact the source repositories or model providers during replay.

For versioned-revocation, retain approval byte-for-byte and evaluate the separate withdrawal revisions against the pinned approval and current context. Only a verified authorised later revision with an exact link and matching scope revokes it. Known invalid/rejected candidates remain visible and do not revoke the original approval; unresolved provenance/authority and incomplete collection leave current eligibility unknown/unmet. Replay independent mutations as defined in the fixture README, compare every expected assertion, and compare the approval to expected.preserved_approval.

For criterion-identity-mutations and exception-identity-mutations, first assert the approved baseline is accepted, then replay each isolated mutation from a fresh copy. Require rejection for every claimed decision, goal, policy-control source, subject/target and authority comparison, including unverified/missing authorisation. Requirement identity must bind all three sides independently: claimant locator, trusted current assessment and decision scope. Control IDs/pinned policy sources and criterion owner/ID/revision each have isolated mutations in all three branches. This is mutation-oriented fixture coverage; no resolver has been executed.

For identity-and-revisions, compare evidence definitions within the owner repository namespace, preserve immutable existing references, and reject duplicate/reused identities rather than overwrite them. Goals may share one defined reference; defining conflicting objects under one ID is malformed.

For evidence-adversarial, merge defaults with case fields (case target overrides default target), resolve dependencies, then compare every expected axis. The synthetic test adapter selects exact names; synthetic review adapter models the configured actor/App/timestamps/format/prefix constraints. These adapters are fixture mechanisms, not assertions about historical provider output. `assessment` is an explicit authorised-human input in the synthetic case; absent it correspondence stays unknown. None-with-reason resolves the exact decision revision and validates its scope against requirement_context and the reference subject, including complete goal owner/ID/revision. Equal revision numbers on different goals or owner repositories cannot share an authorisation. Version-bound requirement_ref must also match: exact criterion revision, or control ID within the exact pinned policy source. Compare the reference subject and decision scope to the current target; a stale exception cannot waive the new head. An applicable verified approved exception may satisfy that requirement without producing successful evidence; pending, unavailable, wrong-scope or superseded authorisation may not.

For gate-refresh, defaults give the initial snapshot; a case `patch` shallowly replaces top-level fields, then ordered events update it. CI events select the highest eligible run_attempt (same synthetic workflow); lower attempts arriving later remain historical and cannot replace that selection. Review events update that subject's review observation; edit/delete revoke its accepted receipt. A head change makes earlier evidence stale, invalidates in-flight assessments and requires new claim assessment for the new subject. Collection/publication events exercise the race; duplicate observations with identical fingerprints cannot create distinct final assessments. Missing observations start pending. Expected sets and final outcomes are assertions, not a full output schema.

For the historical-shaped fixtures, compare exact expected ID sets and revisions. Inspect both original intent and changed intent if a future extension adds authorised goal revisions. The test must retain unknown regions and held decisions. For bounded execution, count every supplied attempt, sum known spend/elapsed time, compute incomplete items as requested minus validated IDs, and reject dispatch if any attempt/cost/elapsed-time/authority condition fails. A zero process exit does not establish complete output. Replay each bounded boundary_case independently using the parent item/authority defaults; elapsed-time-only must stop despite remaining attempts and cost.

## M1: smallest observable vertical slice

Resolve D-01–D-04 and D-08 before implementation choices depend on them. Default recommendation is a small Node 24 ESM CLI, subject to AJ's decision; this is a tooling preference, not a benchmark result.

| Command/capability | Proposed behaviour | Observable acceptance |
| --- | --- | --- |
| `init` | Inspect a designated repo and prepare a minimal bootstrap proposal in memory. Default observation mode; report existing agent guidance, policy, CI, specs and invariants. M1 write/apply semantics need separate approval. | Two runs against the same snapshot propose the same content without duplicating files or changing the repo. Existing AGENTS/CLAUDE instructions and controls appear as preservation constraints. |
| `doctor` | Read installation/version drift and available GitHub metadata using existing credentials; distinguish unsupported config, missing controls, denied access and unknown state. | Malformed/absent policy produces explicit diagnostics; 403/ambiguous 404/network failure does not masquerade as an empty healthy repository. Dirty checkout is reported; no overwrite occurs. |
| `plan` | Render exact proposed repo-local changes plus separate external/admin prerequisites. Include source snapshot and rationale; default preview only. | No filesystem/GitHub mutation, no implicit deployment/merge authority. Existing guides/workflows are reconciled through targeted proposed additions. Repeated output is stable apart from explicitly identified observation times. |
| Observe-only evidence inspection | Report source/check/review identity, current/stale/unavailable status and unsupported evidence adapters; show acceptance correspondence as unknown unless a scoped assessment exists. | Concurrent CI/review arrival produces the same final combined report. Unsupported resolver types, partial pagination and current-head races remain pending/unknown. |

Market Radar at the recorded tree is the first adoption sample. Create an offline synthetic tree shaped like its governance layout for destructive/invalid-config tests; use real source read-only for inventory comparison. No partner data, live model call, gate installation or issue #10 remediation belongs to M1 proof by default. Full evidence execution, semantic extraction and runner exercises remain later milestones.

Additional M1 tests to add: unknown protocol/config major version; incompatible adapter; protected workflow changes in a PR; same-name check from an untrusted producer; repeated init/plan with pre-existing instructions; missing base/stack ancestry; unrelated successful test; stale human authorisation; goal revision invalidates acceptance; mixed evidence snapshot; and preservation of existing CI/coverage requirements. M0 fixtures are a seed corpus, not exhaustive coverage.

## Evaluation method and release criteria

For the seeded cases require every expected assertion and visibility requirement to hold; report numerator/denominator separately for valid reference resolution, mismatch detection and material semantic-change recall. A single omitted labelled material change fails the seeded semantic view. Do not extrapolate this small deliberately authored corpus to production defect rates.

Before adding probabilistic audits, obtain an independent human-labelled held-out corpus with criterion/evidence correspondence and material-change regions; report precision, recall, disagreement and unknowns per task. Preserve negative controls such as long persuasive packets with irrelevant evidence. Jev scores must remain exploratory until calibrated against those labels. No score alone grants approval.

Pilot metrics to collect later: interventions per supported claim, current-head review convergence, time to human decision, unresolved/unknown share, spend per claim and escaped defects. Define observation windows and denominators before comparing runs. Exact live spend/retry limits are AJ's D-07 decision, not the invented fixture numbers.

M0 delivery validation uses JSON parsing, ID/reference/source-path consistency and manual contract review. These checks establish fixture integrity only. Source code tests, builds, browser work and model experiments are not necessary for this documentation-only change. Any later resource-intensive validation must own one monitored process group, preserve its session to observed exit, obey the 4 GiB default RSS ceiling for Node tests, and verify cleanup before another run.

## Review evidence and issue disposition

The [M0 review record](m0-review-record.md) documents independent findings and local validation. The PR conversation retains automated review receipts and per-finding disposition at their exact heads. Record reviewer, reviewed commit/snapshot, finding, disposition and validation. Automated review is invalidated by any PR head change and must complete again at the final head. A clean current-head GitHub Codex review is sufficient automated review evidence for this M0 PR under AJ's instruction; it is not the full protocol gate. Never treat a pending, cancelled, stale or merely reacted review as passed.
