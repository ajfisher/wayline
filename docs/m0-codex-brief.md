# M0 discovery and protocol proposal: Codex hand-off

**Authoritative task:** [Wayline issue #1](https://github.com/ajfisher/wayline/issues/1).

## Working method

1. Read `AGENTS.md`, `docs/intent.md` and `docs/extraction-map.md`.
2. Inspect 3FC and Timesheets scripts, workflows, tests, packets, invariant registries and ADRs **read only**, starting from the immutable commit SHAs recorded in `docs/extraction-map.md`. If GitHub permissions are unavailable, explicitly identify missing evidence and ask for it. Do not invent or infer unseen code.
3. Add an evidence-backed comparison: shared invariants, configurable differences, domain-specific rules, accidental drift and unresolved choices. Pin each source reference to the inspected commit and note confidence. You may check the current `main` separately for drift, but do not replace or silently refresh the baseline snapshot.
4. Produce a **proposal** for a minimal versioned protocol. Separate goal/criterion/claim/evidence/semantic change/finding/decision/checkpoint/work-unit records. Distinguish risk tier, review priority and execution authority.
5. Define typed evidence reference grammar and resolution states (including stale, missing, not run, mismatched and explicit none-with-reason). No free-text `PASS` as proof.
6. Add **synthetic/redacted** fixtures linked to 3FC #111, Timesheets #222 and Market Radar issue #10. Record exact relevant PR commit SHAs for historical fixtures, not just mutable PR URLs; define expected cumulative change and review behaviour for each.
7. State the smallest CLI vertical slice for M1 (`init`, `doctor`, `plan`) and observable acceptance tests, without writing the production CLI at M0.
8. Make one reviewable PR, reference issue #1 and list human decisions to resolve before implementation.

## Hard boundaries

- **M0 only:** Referenced repositories are read-only. Do not modify TTX or 3FC. In future Wayline releases, changes to a managed repository require an explicit per-repository authority policy and task-level permission; this milestone's read-only constraint is not a permanent ban on authorised execution.
- Do not copy sensitive/proprietary source contents, exports, credentials or partner data into this personal repository.
- Do not alter GitHub rulesets, enable auto-merge, deploy, change organisation secrets or attempt broader orchestration.
- Preserve uncertainty instead of replacing missing evidence with a plausible explanation.
- The original Jev evaluation is linked/summarised in Notion; its probabilistic scores are exploratory, not observed defect rates.
- No dependency on a running Codex session, service or private transcript as a source of truth.

## Required outputs

- `docs/research/extraction-map.md`
- `docs/protocol/v0-proposal.md`
- `docs/protocol/evidence-refs.md`
- Synthetic fixtures in `docs/fixtures/` with explicit expected results
- `docs/research/m0-evaluation-plan.md`
- An explicit list of unresolved decisions

**Next stage after approval:** M1 repository inspector/bootstrapper against Market Radar in observation mode.
