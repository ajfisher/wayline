# Wayline: intent and boundaries

Status: v0 design baseline. See the [M1 profile](protocol/m1-profile.md) for the implementation scope.

## Intended outcome

A locally installed, provider-independent CLI that keeps autonomous software delivery aligned with versioned human intent, checks claims against real evidence, and shows humans consequential changes and decisions without reconstructing every PR and file. First use: one solo developer and one manual, bounded execution lane.

## Problems being solved

1. Agents can implement and iteratively remediate code, but a human still dispatches many routine transitions between tasks, CI, review and QA.
2. Existing review packets, even when formally complete, can contain unverified assertions or irrelevant evidence.
3. Stacked work and long refinement histories obscure the cumulative change against the original goal and what is new since a human last reviewed it.
4. Two repos have evolved independent but related versions of the same quality-governance machinery, creating drift.

## Principles

- Original goal, authorised changes to it, and human checkpoints are durable, versioned facts.
- The review unit is a **meaningful change to behaviour, contracts, assumptions, invariants, authority or operations**, not a file.
- Separate **policy risk** (which checks apply), **attention priority** (what a human needs to inspect), and **execution authority** (what agents may do).
- Distinguish successful test/check execution from evidence actually proving an acceptance claim.
- Evidence references must be resolvable, version-bound and inspectable; record inferred, disputed and unknown states separately.
- Deterministic GitHub controls enforce policy. Probabilistic checks, including Jev, may flag uncertainty but cannot grant merge authority.
- The CLI must preserve repo-specific domain rules, tests, safety boundaries and secrets. Do not copy proprietary data into this repository.
- Agent sessions are disposable. State must survive them through Git/repo and shared GitHub artefacts.
- Prefer cheap deterministic status checks; bound model invocation, retries and spending.
- Automate evidence collection; make additional verification proportional to risk and uncertainty. Every additional process rule must justify the failure it prevents and its overhead while preserving mandatory safety and authority controls.

## Version zero scope

- Compare existing review workflows to identify shared mechanics and choices that belong to each repository.
- Propose goal/claim/evidence/change/checkpoint schema with synthetic historical fixtures.
- Next milestone: `wayline init`, `doctor`, `plan` and observation-mode adoption.
- The [M1 implementation profile](protocol/m1-profile.md) bounds that first slice; the full research record model and exception lifecycle are not prerequisites.
- Later: advanced evidence resolvers, semantic/cumulative review view, one bounded `wayline run` transition.

## Explicitly deferred

Autonomous merging, production deployments, hosted service, orchestration daemon, multideveloper leases, a large dashboard, and opaque model-driven workflow transitions.

## Pilot and evaluation

- Run the [adoption demonstration](protocol/m1-profile.md#adoption-demonstration) in observation mode.
- Evaluate the historical [3FC #111](https://github.com/ajfisher/3fc/pull/111) review alongside the [synthetic stacked review](fixtures/stacked-release-review.json).
- Metrics: evidence-reference validity, semantic-change recall, human interventions per verified claim, review convergence, defects escaping merge, cost per claim.

## Source-of-truth rule

GitHub records dated project decisions and review discussions. After an M0 proposal is reviewed and accepted, versioned protocols, schemas, executable policies and tests in this repo are canonical. M0 must clearly mark proposals and avoid presenting hypotheses as implemented guarantees.
