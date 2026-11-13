# M1 implementation profile

Status: **M1 subset accepted in [issue #4](https://github.com/ajfisher/wayline/issues/4), 22 October 2026**. This profile narrows the [v0 research proposal](v0-proposal.md); the full record model and fixture corpus are not M1 dependencies. M1a and M1b are complete. M1c covers [source and CI](https://github.com/ajfisher/wayline/issues/14) and [review](https://github.com/ajfisher/wayline/issues/19) observations. The consequential-change experiment (#18) and M1d demonstration are separate. M1 succeeds when Market Radar can be inspected usefully without replacing its controls or building a delivery engine.

## Required for M1

Build a manually invoked local CLI with `init`, `doctor` and `plan`. Use existing Git and authorised GitHub read access; report denied or unavailable access without requesting broader permissions automatically. Observation is shared command behaviour, not another mandatory workflow stage.

| Capability | Minimum useful result |
| --- | --- |
| Repository inspection | Identify repository and base/head snapshot, dirty state, agent guidance, linked intent/specs, policies, workflows and existing quality controls. Report absent or incompatible inputs and drift; do not infer missing domain rules. |
| `init` | Discover the repository and emit a minimal bootstrap/configuration proposal to stdout. Preserve existing guidance and controls; preview only, with no installation or repository writes. |
| `doctor` | Diagnose configuration/version drift, access, evidence identity/currency and observable control state. Missing, denied, unsupported, stale and unknown are distinguishable from healthy or successful. |
| `plan` | Show exact proposed repository changes and separate external prerequisites, with source snapshot and rationale. Proposals must preserve existing guidance and controls; if preservation is uncertain, omit the edit and report the prerequisite. Preview only; no apply, workflow installation or permission changes. |
| Observation-only assessment | Automatically collect source/check/review references and observations using the supported parts of [the evidence grammar](evidence-refs.md). Bind source ranges to commits, checks to producer/workflow/head/attempt, and reviews to provenance/reviewed SHA/status/findings. Unsupported review formats remain unverified. Recheck mutable metadata and head before reporting current state; incomplete collection remains unknown. |

Emit a readable report and versioned structured output with snapshot, inspected scope, references, observations and diagnostics. Generate these fields from collected facts wherever possible. Use existing issue/spec links as intent inputs; no mandatory goal/claim/decision/checkpoint graph, manual packet or persistent operational database. Identical inputs produce identical substantive output; observation times and timings are explicitly separate.

Assess only inspected controls. A successful check or clean review does not prove a behavioural claim; correspondence defaults to unknown. Do not declare whole-goal acceptance, waive a requirement, publish a gate result or infer write/merge authority. Retain existing CI, QA, review, safety and human authority requirements, including controls M1 cannot interpret. Unknowns stay visible rather than becoming pass.

## Designed but deferred

Full exception authorisation, revocation and supersession; test/deployment/artifact/trace resolvers; general claim acceptance; semantic change extraction and cumulative checkpoint views; autonomous orchestration and remediation; multi-developer coordination; enforcement installation and auto-merge are outside M1. Auto-merge is not authorised by any milestone proposal. M1 does not run cited tests, trigger reviews, call models or repair Market Radar issue #10.

An authorised exception is a **policy decision**, not evidence that a behaviour works. Evidence may establish who authorised it and its scope; a future policy evaluator may apply it without turning missing behavioural evidence into proof. The research `none` locator is a proposed link to that decision, not an M1 resolver requirement. For M1, report such inputs as unsupported with the underlying requirement unresolved; never apply a waiver. The exception/transition matrices remain future research contracts, unchanged.

## Verification efficiency

Preserve mandatory safety and authority controls. For additional verification, collect existing evidence automatically, prefer cheap deterministic inspection, and scale extra scrutiny to policy risk, uncertainty and consequence. Reuse valid immutable observations within their bound snapshot; refresh mutable metadata before claiming currency. Avoid duplicate forms or review stages for facts already obtainable from Git/CI/review systems. More required fields or reviewers are not themselves evidence of greater correctness; Jev remains exploratory.

Every proposed additional process rule must identify the failure it prevents (a source finding or reproducible counterexample), why existing controls are insufficient, expected human/time/model overhead, and how to evaluate or remove it if ineffective. Keep that rationale with the rule; do not add a mandatory per-claim justification form. Optional checks cannot weaken required controls or grant authority, and future model-assisted checks need explicit time/cost bounds.

Measure verification wall time, active human time and attributable model cost per **verified behavioural claim** later: count unique criterion-version/implementation-snapshot claims backed by a scoped deterministic assertion or authorised human assessment. Include failed/retried verification in cost, distinguish elapsed time from concurrent stage totals, and report unknown share and denominators. With zero verified claims report the ratio as unavailable, not zero. M1 records lightweight collection timings and zero model calls/cost; it does not claim a verified-claim rate or require a measurement platform.

## Market Radar demonstration

Use the [recorded adoption snapshot](../fixtures/README.md#source-provenance-and-limitations), `1f470aa9b3fe2ec6251892d155a8e110ac435f61`, for reproducible read-only inventory, and record a fresh head separately if inspecting current metadata. Use a synthetic offline tree and metadata responses for fault cases; no confidential operational data is needed.

1. Run all three commands twice on the same snapshot. Compare substantive output and proposals; hashes of existing guidance, policies and workflows plus Git status remain unchanged. Separately assert that emitted init/plan changes preserve every discovered guidance, policy, workflow and quality control, allowing only non-weakening additions. A proposed deletion, replacement, disabled required check or widened authority fails the demonstration even though it was not applied. Uncertain preservation produces a diagnostic, not a proposed edit. No repository or GitHub writes occur.
2. On the synthetic counterpart, inspect one source range, check and review. Show exact binding and separate execution, provenance, currency and unknown correspondence. Failed CI remains failed alongside clean review; reversing arrival order gives the same final report.
3. Deny access, use an unsupported config/reference, supply stale evidence and change head during collection. Each produces a specific diagnostic and unknown/unresolved state, never healthy by omission. No exception mechanism is needed to demonstrate these outcomes.
4. Report inspected/unsupported controls, collection time and zero model cost. AJ can identify existing protections, proposed bootstrap changes and evidence gaps without reconstructing the repository by hand. Source/check/review tests for this scope pass; the full M0 research corpus is not a release gate.

## Accepted first-slice decisions

AJ accepted **(1)** preview-only init/plan, with no apply or repository configuration writes, and **(2)** existing issue/spec links as initial intent, with no mandatory new Wayline record graph. Both narrow D-01. Issue #4 also accepts the M1 subset of D-02/D-03/D-08: source/check/review inspection, explicit unknowns, diagnostic-only reporting and unsupported-version diagnostics. These are staged across M1a–M1d; acceptance does not authorise implementing later stages during M1a. D-04–D-07 and migration/enforcement decisions remain deferred. Packaging, formatting and adapter internals are implementation choices within this boundary, not additional architectural approval stages.
