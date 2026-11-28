# M0 discovery and protocol proposal: Codex hand-off

Historical discovery brief for [Wayline issue #1](https://github.com/ajfisher/wayline/issues/1).

## Working method

1. Read `AGENTS.md`, `docs/intent.md` and `docs/extraction-map.md`.
2. Inspect existing review scripts, workflows, tests, packets, invariant registries and ADRs **read only** at pinned commits. Report gaps in evidence and access explicitly. The [design rationale](research/extraction-map.md) links to public examples.
3. Add an evidence-backed comparison: shared invariants, configurable differences, domain-specific rules, accidental drift and unresolved choices. Pin each source reference to the inspected commit and note confidence. You may check the current `main` separately for drift, but do not replace or silently refresh the baseline snapshot.
4. Produce a **proposal** for a minimal versioned protocol. Separate goal/criterion/claim/evidence/semantic change/finding/decision/checkpoint/work-unit records. Distinguish risk tier, review priority and execution authority.
5. Define typed evidence reference grammar and resolution states (including stale, missing, not run, mismatched and explicit none-with-reason). No free-text `PASS` as proof.
6. Add **synthetic** cases for iterative review, cumulative stack change and bounded remediation. For historical examples, record the exact relevant PR commit SHAs alongside any mutable PR URLs. Define expected review behaviour for each case.
7. State the smallest CLI vertical slice for M1 (`init`, `doctor`, `plan`) and observable acceptance tests, without writing the production CLI at M0.
8. Make one reviewable PR, reference issue #1 and list human decisions to resolve before implementation.

## Hard boundaries

- **M0 only:** Referenced repositories are read-only. Future changes to a managed repository require an explicit per-repository authority policy and task-level permission.
- Do not copy sensitive/proprietary source contents, exports, credentials or partner data into this personal repository.
- Do not alter GitHub rulesets, enable auto-merge, deploy, change organisation secrets or attempt broader orchestration.
- Preserve uncertainty instead of replacing missing evidence with a plausible explanation.
- Treat probabilistic evaluation scores as exploratory until validated against labelled outcomes.
- No dependency on a running Codex session, service or private transcript as a source of truth.

## Required outputs

- `docs/research/extraction-map.md`
- `docs/protocol/v0-proposal.md`
- `docs/protocol/evidence-refs.md`
- Synthetic fixtures in `docs/fixtures/` with explicit expected results
- `docs/research/m0-evaluation-plan.md`
- An explicit list of unresolved decisions

**Next stage after approval:** M1 repository inspection and bootstrap previews in observation mode.
