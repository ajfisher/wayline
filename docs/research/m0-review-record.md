# M0 review and validation record

Status: inspection evidence for this documentation/fixture proposal, 20 October 2026. Future resolver/gate/runner behaviour has not been executed. Review provenance for the final committed head is recorded in the linked PR conversation; any later head change requires renewed automated review.

## Independent reviews

Three dedicated `gpt-6.1-sol` subagents reviewed the working draft independently: QA at medium reasoning, architecture and engineering at high reasoning. All were explicitly read-only and prohibited from launching tests, builds, browsers, model-provider calls or further agents. Engineering independently inspected the two pinned implementation trees. QA and architecture inspected the proposal/fixtures. These are draft reviews, not a claim of independent runtime validation or human approval.

| Reviewer / finding | Correction | Focused recheck |
| --- | --- | --- |
| QA P2: pending none-with-reason could evade assertion | Moved `requirement_satisfied: false` into the explicit-none case's `expected` object; replay must assert it. | Resolved; no new material P1/P2 finding. |
| QA P2: elapsed-time budget untested independently | Added a time-only bounded case with remaining attempts/cost and enforced elapsed time in replay requirements. | Resolved; no new material P1/P2 finding. |
| Architecture P2: evidence identity conflicted with core record envelope | Added record owner versus subject repository, repository-wide immutable evidence IDs and explicit exception to revisioned intent envelope. Four collision/immutability cases preserve historical links. | Resolved; no new material P1/P2 finding. |
| Architecture P2: successful older same-head execution could retain readiness | Defined policy/adapter selection and supersession; added newer pending, newer failed and delayed-old-success scenarios. | Resolved; no new material P1/P2 finding. |
| Engineering P2: missing/ambiguous selector falsely called current | Changed both expectations to unknown freshness, independently of source-file presence. | Resolved; no new material P1/P2 finding. |

Each reviewer confirmed their corrections in a subsequent focused read-only pass. No P1 findings were raised. Historical GitHub IDs and live-main resolution were collected by the primary agent; the engineering reviewer did not independently verify those live API observations.

## Local validation observed

A bounded Python inspection completed successfully with actual exit code 0. It checked six standalone JSON fixtures with duplicate-key rejection, required envelopes, unique fixture/case IDs, expected case counts, seven resolver axes, explicit-none assertion placement, local Markdown links, and existence of 46 pinned source objects. It also checked the nine real stack snapshots for parent base/head equality and Git ancestry, synthetic cumulative IDs, retry spend/completion arithmetic and independent elapsed-time exhaustion. The initial validation covered 39 matrix cases, three narrative scenarios and one separate time-only boundary case. After the GitHub P1 correction below, a second inspection exited 0 for all six JSON files and 44 matrix cases, including exact decision revision/requirement links, expected waiver assertions and local links. `git diff --check` passed.

These checks validate data and links; they do not execute proposed semantics. Source test suites, coverage, builds, browser acceptance, model experiments and live issue remediation were not run. No test workers were launched. The changed-file inventory is Markdown plus synthetic JSON; source bodies, datasets, private logs and credentials are not included.

## GitHub automated review

[Codex P2: cover every claimed exception comparison](https://github.com/ajfisher/wayline/pull/3#discussion_r4324032684), raised against `c0cc1ed477eae7dd17652d65563e5a6916f9932e`, identified unexercised fields. Added a standalone exception mutation fixture with a valid baseline and isolated changes to decision owner/ID/revision; goal owner/ID/revision; control ID and policy source owner/commit/path; subject/target owner/commit; policy snapshot; authority; verification state; and pending/revoked decision state. A missing-authorisation case is separate. These are future executable assertions, not a claim that an implemented resolver detects the mutations. QA completed a focused read-only review of the baseline, all mutation paths and expected outcomes with no new material P1/P2 finding. Integrity validation exited 0 for seven JSON fixtures and 72 matrix cases, including valid isolated mutation paths and explicit rejection assertions. Renew current-head automated review after this fixture addition.


[Codex P1: include goal identity in exception scope](https://github.com/ajfisher/wayline/pull/3#discussion_r4323965000), raised against `14544d4166f279dd7949fc6cefa9a9e4be009ecf`, identified that a goal revision number alone could match another goal. Assessment context and decision scope now carry complete `goal_ref: {repo, id, revision}` and must match all fields. Added wrong-goal, wrong-goal-owner and wrong-policy negative cases; each retains the unmet requirement. The exact-version decision binding remains unchanged. A further architecture recheck identified independently revised criteria as another scope boundary. Requirement refs now bind an exact criterion revision or control ID within an immutable policy source. Added an approved criterion case, unchanged-goal/head/policy with revised criterion, and stale-reference target. Architecture and QA each rechecked the complete correction and reported no remaining material P1/P2 issue. Final integrity inspection exited 0 with 50 matrix cases, versioned exception links, 46 pinned source objects and local links. Renew automated review after these corrections.


[Codex P1: bind none exceptions to a decision revision](https://github.com/ajfisher/wayline/pull/3#discussion_r4323919281), raised against `5aaad1ba5f171365382af12028003f66b261fd72`, identified an unversioned authorisation link. The locator now pins decision owner/ID/revision and affected requirement; validation compares verified authority and subject/goal/policy scope and checks revocation/supersession without substituting a newer decision version. Added approved, missing-pinned-revision, wrong-requirement, wrong-snapshot and superseded-approval cases. The original pending reference remains unwaived. Dedicated architecture and QA reviewers each completed a focused read-only recheck of the correction with no new material P1/P2 finding. Automated review must be repeated after this correction.


The PR conversation is the current-head review ledger: it records the actual reviewed SHA, receipt source, findings and their disposition. Complete Codex review and resolve raised issues before handing this PR to AJ. No gate workflow is added for M0, and a clean automated review does not approve the protocol choices or authorise merge. AJ's explicit M0 review instruction governs this PR; the proposed full protocol gate still combines all required controls.
