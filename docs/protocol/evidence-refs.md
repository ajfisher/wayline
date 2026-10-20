# v0 typed evidence references

Status: **proposal, not an implemented resolver or accepted contract**. Source motivation: [extraction map K/E/G/T](../research/extraction-map.md). Current packet parsers check evidence presence; this design adds identity and inspection without claiming mechanical proof of arbitrary behaviour.

## Grammar

The canonical proposed reference is a JSON object, not a free-text URL. Markdown may display a generated link, but the structured record is authoritative. All examples in [fixtures](../fixtures/README.md) are synthetic unless explicitly inside `source_refs`.

Common envelope (required): `version: 1`, record-owning `owner_repo`, stable `id`, `type`, `subject: {repo, commit}`, `locator`. `repo` is a case-normalised GitHub `owner/name`; an adapter records provider/host separately in its policy. `commit` is a full 40-character lowercase Git SHA for this GitHub/SHA-1 v0 proposal. Other object formats require an explicit later version; never silently truncate them. `owner_repo` uses the same owner/name grammar and identifies where the record is owned; `subject.repo` identifies where the evidence lives. `id` is opaque and unique within the owner repository namespace, shared across its goals. References are immutable: changing locator or subject allocates a new ID and preserves the old record. Links resolve by `(owner_repo, id)`; unqualified IDs mean the current owner repository. Duplicate definitions or reuse for different content are malformed, never last-write-wins. Grammar version is structural, not an intent-record revision.

`type` is exactly one of `source`, `test`, `check`, `deployment`, `review`, `artifact`, `trace`, `none`. Each `locator` is the corresponding tagged shape below. Reject duplicate JSON keys, wrong types, missing required fields and unsupported versions/types. Do not interpret unknown locator fields as accepted semantics; report them as unsupported. Observation metadata is stored separately and cannot be supplied as proof by the claimant.

| Type | Required locator fields | Resolution / validation |
| --- | --- | --- |
| source | `path`, `start_line`, `end_line` | Resolve blob at subject commit, then 1-based inclusive nonempty line range. Require start ≤ end ≤ blob length. Source existence has no execution result. |
| test | `path`, `selector`, `adapter`; optional `execution_ref` | Resolve test source at commit and one exact full hierarchical test name using the named/versioned test adapter. Duplicate/dynamic names without enough identity are ambiguous. If execution_ref is provided, it must name a check reference for the same subject and expose a result for this exact selector. A suite pass alone cannot prove the selected test ran. |
| check | `provider`, `check_run_id`, `run_attempt`, `name`, `workflow_path` | Positive integer IDs/attempt; fetch exact run, workflow identity and trusted producer, repository and head binding. `provider` is `github` in v0. Compare required name and workflow to policy, not name alone. Distinguish check ID from workflow run ID; record parent run ID in the observation. |
| deployment | `provider`, `deployment_id`, `environment` | Fetch exact GitHub deployment and latest status; bind repo, commit, environment and trusted deployment producer. Environment existence or a URL is insufficient. Record status ID and fetch time. |
| review | `provider`, `object_kind`, `object_id`, `adapter` | `object_kind` is `review` or `issue-comment`; positive integer ID. Fetch object, actor/App provenance, timestamps, reviewed SHA and independent finding/thread state through the named/versioned adapter. Current is a currency state, not a clean finding disposition. |
| artifact | `provider`, `artifact_id`, `sha256`, `run_ref` | Positive GitHub artifact ID, lowercase 64-hex expected content digest and a check reference. Bind artifact to that run's repo/head/attempt and compare digest. Expired/deleted artifacts are missing; inability to fetch is unavailable. |
| trace | `artifact_ref`, `record_id` | Reference an artifact record in the same bundle; record_id must identify exactly one event/section within its declared format. No arbitrary local path, private transcript or unauthenticated network fetch. |
| none | `reason`, `decision_ref` | Nonempty reason and explicit decision ID for proposed non-applicability or approved exception. Resolve the decision; pending decisions do not waive requirements. This reports explicit-none and never creates successful evidence. |

Paths are repository-relative POSIX paths; reject empty segments, absolute paths, `.`/`..`, backslashes and NULs. Do not follow symlinks outside the inspected tree. Human-readable URLs are navigation only; derive trusted provider endpoints from policy and IDs, never fetch arbitrary PR-supplied URLs. Execution is not part of resolution: inspect existing records; never run cited scripts or tests automatically. Cycles in execution_ref/artifact_ref/run_ref/decision dependencies are malformed. A test reference with no execution_ref is valid source evidence and has `execution: not-run` unless independently bound execution evidence is supplied.

## Observation record and independent axes

An observation has `id`, `reference_id`, `observed_at`, resolver/adapter versions, policy revision, expected subject, observed subject, source object IDs/timestamps/content digest when available, diagnostics and these independent axes:

| Axis | Values | Meaning |
| --- | --- | --- |
| validation | valid, malformed, unsupported | Can the reference be understood under this version? |
| resolution | resolved, missing, unavailable, ambiguous, explicit-none, not-attempted | Was the exact object found? Access-denied/network failure is unavailable; no exposed object after a successful complete lookup is missing. If API 404 could hide an access denial, use unavailable. |
| binding | matched, mismatched, unknown | Does the located object belong to the specified repo/run/attempt/subject? A supplied run for another commit is mismatched. |
| freshness | current, stale, unknown, not-applicable | Is the valid bound subject still the target snapshot? An old valid reference at its original commit becomes stale relative to a newer target. |
| execution | success, failure, pending, not-run, unknown, not-applicable | A terminal successful exact execution, failed execution, active execution, skipped/no execution, unavailable result, or non-executable source respectively. Neutral is reported as unknown execution with its original conclusion retained; it is not success in this proposal. For a review, success records completed execution, not a clean finding disposition. |
| provenance | verified, unverified, rejected | Is producer identity/transport authentic under trusted adapter policy? A matching name alone is unverified; demonstrated spoofing fails provenance. |
| correspondence | supports, contradicts, irrelevant, disputed, unknown | Separate assessment of the claim against the inspected evidence. Include assessor, method, scope, rationale and source observations. The resolver defaults to unknown. |

Malformed/unsupported references use resolution not-attempted, binding/freshness unknown, execution unknown and unverified provenance; report why. Fields can be unknown together; do not collapse them into a misleading single PASS. Source-only references use execution not-applicable; `none` uses execution not-applicable, freshness not-applicable and resolution explicit-none. For all other types, unavailable information must retain unknown axes rather than copied claimant assertions.

A deterministic domain assertion or authorised human assessment can establish correspondence within its stated scope. A probabilistic model's assessment is an advisory finding and cannot independently establish a required claim, waive evidence, downgrade risk or grant authority. A current passing check with irrelevant assertions remains irrelevant to the claim. Verified provenance is about origin, not correctness.

## Review adapters and currency

General architecture accepts independent reviewer receipts with transport, identity, policy/adapter version, source ID, reviewed commit, completion status and finding disposition. Provider details are adapter configuration. Preserve submitted SHA prefixes and resolved full commits separately; do not rewrite a prefix as if the provider supplied a full SHA.

A candidate Timesheets-compatible adapter follows the [pinned attestation implementation and ADR](../research/extraction-map.md): a formal submitted non-dismissed/non-pending review uses its exact metadata SHA; a clean-comment receipt additionally requires configured bot login, Bot type, GitHub App ID, equal nonempty creation/update timestamps, one calibrated optional receipt prefix and exactly one reviewed hex prefix of at least ten characters matching the requested head. The core protocol does not hard-code its login, text or App ID. Format/identity revisions require calibration and regression fixtures. A prefix match proves a receipt targets this head under those rules; it does not independently prove repository-wide prefix uniqueness.

Retain formal review state and outstanding findings separately. COMMENTED is not automatically clean. A clean comment cannot override outstanding findings, failed CI/QA, missing acceptance backing or a pending human decision. Edits, deletion, dismissal, loss of provenance or changed head revoke the applicable observation. Mere reactions or bot prose without verified commit evidence are unknown/unverified.

## Snapshot and retention rules

Bind observations to goal/criterion version, policy revision, base/head/stack snapshot and exact run attempt where relevant. Refetch mutable GitHub metadata when deciding current readiness. Save observation digests and source timestamps for audit; never claim object IDs or commit links make PR bodies/comments/statuses immutable. An immutable local synthetic fixture can record an observation of a mutable source, with its limitations.

Before publishing a current gate assessment, verify that all relevant inputs still identify the collected snapshot. If head, base, policy, goal or evidence fingerprint changed during collection, mark the assessment invalidated and recompute within a bounded retry budget; exhaustion is pending/unavailable, never a pass. Complete pagination or report incomplete collection. A late assessment may only attach to its own snapshot and cannot replace the latest snapshot's result.

No cross-head reuse is authoritative by default, including rebases with identical patches. Historical evidence remains inspectable as stale; explicit later equivalence policy requires human approval. A same-head run superseded by a newer eligible attempt is stale for required-control selection even if it remains successful as a historical execution. Preserve the superseding run/attempt and policy-selection reason in diagnostics; unknown eligibility cannot satisfy a requirement. A human checkpoint is never silently rewritten. None-with-reason requires the designated authority to approve non-applicability/exception against the specific requirement and snapshot; retain the unmet requirement until then.
