# M0 synthetic fixture contract

Status: proposed evaluation inputs, not an implemented evaluator or historical gate replay.

## Research corpus versus M1 requirements

This corpus explores the wider future protocol; it is not a mandatory M1 conformance suite. The [M1 profile](../protocol/m1-profile.md) requires only repository/bootstrap inspection and observation of source/check/review references. Reuse relevant cases for those capabilities and add focused command-preservation/access tests when implementing M1. The exception identity, criterion authorisation, revocation and supersession matrices are designed but deferred; neither parsing their decision graph nor passing those matrices is an initial CLI/resolver dependency. Semantic extraction, full gate enforcement and bounded orchestration scenarios likewise remain future research. No JSON fixture changes are required by this scope refinement.

Each `.json` file is standalone valid JSON with integer `version: 1`, `id`, `status: synthetic`, `source_refs`, `inputs` and `expected`. `source_refs` holds real repository/commit/object provenance only. Everything inside `inputs` and `expected` is invented, including all `example/synthetic` identifiers, hashes, costs, timestamps and decisions. No fixture requires live network access or private data. Resolver cases are isolated alternative worlds: repeated synthetic reference IDs across cases are never merged. Within one world all evidence definitions share a repository namespace and are immutable.

`expected` is a set of required assertions for a future harness, not the full wire shape of CLI output. Arrays of expected IDs are exact sets unless explicitly ordered. Cases with `patch` shallowly replace fields in their file's `inputs.defaults`; `events` are applied in the given order and `expected` describes the final snapshot unless checkpoints are explicitly listed. For criterion-identity-mutations, exception-identity-mutations, versioned-revocation, versioned-supersession, criterion-revocation and criterion-supersession, deep-copy inputs.baseline for each case, then apply its ordered mutations. A path is an array of exact object keys/array indices starting at the baseline root; replace requires an existing path and remove deletes it. A malformed mutation fails fixture loading. In all four versioned-transition matrices, candidate provenance uses verified/rejected/unverified as in the evidence axes: rejected is a demonstrated rejection; unverified or missing provenance, and null/missing authority, leave current eligibility unknown. Compare the case expected assertions using only the mutated baseline; cases never accumulate changes. Resolver cases supply synthetic `available` objects as the entire offline source store. No lookup outside that store is allowed. Some decision objects are observed eligibility projections: revoked/superseded results do not imply rewriting historical decision records. The transition matrices and evidence-adversarial supersession case additionally provide separate historical approval and linked successor records for validation. The fixture envelope is intentionally not a comprehensive protocol schema.

| File | Intended proof |
| --- | --- |
| `timesheets-stack.json` | Full stack versus final-PR delta; unchanged integrity constraint, uncovered evidence and pending domain decision; unknown diff region stays visible. |
| `3fc-refinement.json` | Iterative findings, exact-head invalidation, cumulative history and since-checkpoint view; current review still may have findings. |
| `market-radar-bounded.json` | Partial output is not completion; retries consume attempts/spend, leave explicit incomplete items and stop within authority. |
| `evidence-adversarial.json` | Orthogonal reference/result/provenance/correspondence states, including missing/unavailable/stale/mismatched and explicit absence. |
| `versioned-revocation.json` | Preserved approved revision plus linked authorised withdrawal; exact-link/scope/authority negatives and incomplete lookup. |
| `versioned-supersession.json` | Preserved approval plus a separately versioned approved replacement; strict ordering, exact supersedes_ref, scope/authority negatives and incomplete lookup. |
| `criterion-revocation.json` | The withdrawal matrix for a revisioned criterion, including independently wrong criterion owner, ID, revision and requirement kind. |
| `criterion-supersession.json` | The replacement matrix for a revisioned criterion with the same identity and uncertainty boundaries. |
| `criterion-identity-mutations.json` | Exact criterion owner/ID/revision binding independently at claimant, current context and decision scope. |
| `exception-identity-mutations.json` | One-field-at-a-time exception identity/authority rejection, with a positive baseline. |
| `identity-and-revisions.json` | Repository-wide ID collision, immutable locator changes and record owner versus evidence subject. |
| `gate-refresh.json` | Independent review/CI, combined assessment, failure precedence, order independence, evidence revocation, changed-head race and unknown visibility. |

## Source provenance and limitations

The Timesheets fixture records the nine PR snapshots fetched on 20 October 2026. Parent base/head equality and Git ancestry support the stack chain. Each entry's `observed_base_commit` is API metadata at inspection, not a promise that a PR's base never moved. The original common ancestor is separately verified. Historical final PR [#222](https://github.com/Tetratherix/timesheets/pull/222) is head `2d5b56ecccdef869d81e94fccb7b46c56e18f5f8`; its final clean comment object is `5216976375`, App `1144995`, created/updated `2026-08-07T12:20:00Z`, with reviewed prefix `2d5b56eccc`. Another clean comment `5213996344` targets `682bcb3fb5` and is historical, not final-head evidence. No formal GitHub review was returned for #222.

3FC [#111](https://github.com/ajfisher/3fc/pull/111) is base `1b1257bba6d841d541e2ec0d062b3ceb819b269b`, head `9d8619638aeac9e22a1b08daf93d72ba082f0078`. Formal review `4838370621` targets `0eceddc8f09e569a3b771c863c68ccea8fee44b2`; final review `4888118989` targets the head and has finding comments `3739981689` and `3739981695`. These findings are not evidence of a clean final review; their eventual domain disposition is not asserted here. Synthetic remediation states are illustrative.

For historical check identity examples, inspected REST metadata exposed Timesheets check `92862862778` (`make check`, success at final head) and 3FC check `93057459844` (`merge-gate`, success at final head). Check logs, full attempt-level backing and original human checkpoints were not independently established, so these IDs do not prove acceptance claims or supply fabricated historical execution observations.

Market Radar issue [#10](https://github.com/Tetratherix/market-radar-spike/issues/10) is a mutable issue updated `2026-10-19T05:34:32Z`; commit `1f470aa9b3fe2ec6251892d155a8e110ac435f61` pins the inspected adoption tree, not the issue text. Its synthetic four-item batch is not the reported production batch.

Commit/path links are immutable source references. Review/comment/check/issue IDs identify mutable GitHub objects; capture timestamps, original prefixes and observation limitations instead of calling their contents immutable. M0 does not export their bodies. No original human checkpoint, complete historical gate snapshot, finance approval or private operational log has been invented.
