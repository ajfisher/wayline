# M0 seed: 3FC and Timesheets comparison

Status: **preliminary observations from source revisions verified on 20 October 2026**. This document seeds discovery, not a finished extraction or canonical policy decision. The links below are immutable snapshots, not pointers to the latest `main` branch.

| Dimension | 3FC | Timesheets | First classification |
| --- | --- | --- | --- |
| Policy location | `.github/review-policy.yml`, JSON syntax | Same path, ordinary YAML | Shared concept, serialisation configurable |
| Enforcement | `mode: observe` | `enforcement.mode: observe`, with scoped enforce modes documented | Shared semantics, divergent schema |
| Risk | Low/medium/high from declaration, paths, change types | Same overall approach | Shared invariant |
| Evidence packet | `review-packet-version:1` | `review-packet:v1` | Divergent protocol token |
| Invariants in packet | Table including impact/why valid/evidence | Plain affected-invariant section | Unresolved: avoid prose-only checks |
| CI and QA | `merge-gate`; `deploy-qa` required medium/high | `make check`; `deploy-qa` and environment, QA optional in configured risk tiers | Configurable policy |
| Codex | Reviewer login configured; review advisory, current/stale/unknown/missing states | Current-head review for medium/high, verified clean comment attestation with app ID | Genuine trust/provenance difference |
| Labels | Fine-grained review states and managed families | `review:pass/pending/blocked/configuration-error` | Divergent projection; do not conflate with underlying state |
| Refresh | Single review-gate workflow responds to many events and scheduled sweep | Separate refresh workflow plus native gate job | Implementation difference; evaluate trade-offs |
| Trusted execution | Trusted default-branch checkout with PR target event | Trusted default-branch checkout; separate permissions for refresh | Shared invariant |
| Human approvals | 0 in checked policy | 0 in checked policy | Solo-developer configuration; not a universal default |

## Immutable baseline sources

These two source revisions were resolved and the relevant review policy/process files revalidated on **20 October 2026**. They are the evidence baseline for the comparison table, even after either repository's `main` changes.

| Repository | Inspected commit (full SHA) | Mutable current-state reference (not historical evidence) |
| --- | --- | --- |
| 3FC | `a13813f4e578670cc6e0190fe87e9d36d744e9cb` | [3FC `main`](https://github.com/ajfisher/3fc/tree/main) |
| Timesheets | `8cc1c781f50781db17ac06aef79f48dbff853bdb` | [Timesheets `main`](https://github.com/Tetratherix/timesheets/tree/main) |

**Pinned 3FC artefacts:** [review policy](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/.github/review-policy.yml), [packet](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/.github/pull_request_template.md), [review process](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/docs/review-process.md), [gate implementation](https://github.com/ajfisher/3fc/tree/a13813f4e578670cc6e0190fe87e9d36d744e9cb/scripts/review-gate), [workflow](https://github.com/ajfisher/3fc/blob/a13813f4e578670cc6e0190fe87e9d36d744e9cb/.github/workflows/review-gate.yml).

**Pinned Timesheets artefacts:** [review policy](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/.github/review-policy.yml), [packet](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/.github/pull_request_template.md), [review process](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/docs/08.pull-request-review-system.md), [gate implementation](https://github.com/Tetratherix/timesheets/tree/8cc1c781f50781db17ac06aef79f48dbff853bdb/scripts/review-gate), [Codex attestation ADR](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/docs/decisions/0002-codex-clean-review-attestation.md), [workflow](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/.github/workflows/review-gate.yml), [refresh workflow](https://github.com/Tetratherix/timesheets/blob/8cc1c781f50781db17ac06aef79f48dbff853bdb/.github/workflows/review-gate-refresh.yml).

**Snapshot versus current state:** Findings labelled as historical must use the immutable source revision. A separate, explicitly dated live-`main` comparison can detect later drift and migration opportunities without silently rewriting the baseline. PR numbers alone are navigational, not immutable implementation evidence; fixture extraction must additionally pin the relevant base/head/reviewed commit SHA and evidence run IDs.

## Detailed M0 comparison

The [implementation extraction map](research/extraction-map.md) supersedes this preliminary comparison as the detailed M0 research proposal, with classified findings and inspection limitations. It does not adopt a canonical enforcement policy.

## M0 must test, not assume

- Which behaviours are truly identical once parser, evaluator, GitHub fetch and tests are compared against the pinned baseline, and what has changed on current `main`?
- Whether evidence grammar can remove assertions that only pass presence checks.
- Which review-currency and identity rules are necessary when Codex posts comments instead of formal GitHub reviews.
- Which checks should be blocking, which advisory, and how to keep `observe` clearly distinct from enforcement.
- How to represent material semantic changes across a stack and subsequent refinements, including unclassified/unknown areas.
- Whether the abstraction works without leaking TTX project-specific artefacts, code, data or secrets.

**No full source-code extraction into Wayline.** M0 should link to source implementations, report generalised findings and use wholly synthetic/redacted fixtures. See [issue #1](https://github.com/ajfisher/wayline/issues/1).
