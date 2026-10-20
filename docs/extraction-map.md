# M0 seed: 3FC and Timesheets comparison

Status: **preliminary observations from main-branch artefacts as checked on 20 October 2026**. This document seeds discovery, not a finished extraction or canonical policy decision.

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

## Source pointers

- [3FC review policy](https://github.com/ajfisher/3fc/blob/main/.github/review-policy.yml), [packet](https://github.com/ajfisher/3fc/blob/main/.github/pull_request_template.md), [review process](https://github.com/ajfisher/3fc/blob/main/docs/review-process.md), [gate implementation](https://github.com/ajfisher/3fc/tree/main/scripts/review-gate).
- [Timesheets review policy](https://github.com/Tetratherix/timesheets/blob/main/.github/review-policy.yml), [packet](https://github.com/Tetratherix/timesheets/blob/main/.github/pull_request_template.md), [review process](https://github.com/Tetratherix/timesheets/blob/main/docs/08.pull-request-review-system.md), [gate implementation](https://github.com/Tetratherix/timesheets/tree/main/scripts/review-gate), [Codex attestation ADR](https://github.com/Tetratherix/timesheets/blob/main/docs/decisions/0002-codex-clean-review-attestation.md).

## M0 must test, not assume

- Which behaviours are truly identical once parser, evaluator, GitHub fetch and tests are compared?
- Whether evidence grammar can remove assertions that only pass presence checks.
- Which review-currency and identity rules are necessary when Codex posts comments instead of formal GitHub reviews.
- Which checks should be blocking, which advisory, and how to keep `observe` clearly distinct from enforcement.
- How to represent material semantic changes across a stack and subsequent refinements, including unclassified/unknown areas.
- Whether the abstraction works without leaking TTX project-specific artefacts, code, data or secrets.

**No full source-code extraction into Wayline.** M0 should link to source implementations, report generalised findings and use wholly synthetic/redacted fixtures. See [issue #1](https://github.com/ajfisher/wayline/issues/1).
