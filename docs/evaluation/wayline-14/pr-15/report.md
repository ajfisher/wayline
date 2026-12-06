# PR #15 · Candidate changes against issue #14

**Frozen goal** M1c: commit-bound source and CI observations

7 advisory candidates across 11 changed paths, with 2 human questions. Questions come first, followed by other candidates and routine or unclassified work. Order within each group follows the assessor.

[Frozen goal](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md) · [Compared commits](https://github.com/ajfisher/wayline/compare/4af06ef0f5cd0ad707f16a061721447f35f1a426...1071eb381dda24fd70860df5861bd33d0d8c4c82)

Each cited range was located in the supplied Git excerpts. Whether it supports the proposed consequence remains open for independent review.

## Evidence freshness is compared with a rechecked local HEAD

**Human question** Is local HEAD freshness sufficient for this source-only increment before PR-head selection is added?

*behaviour* · A resolved historical source can be marked stale, while an unavailable or unstable comparison can leave freshness unknown.

**Goal** Adds a mutable-head recheck for source observations, using local HEAD as the comparison. [L4](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L4), [L5](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L5)

**Uncertainty** Local HEAD is not the GitHub-reported PR head; a changed comparison may still yield stale when the commits differ.

[After · src/evidence.mjs L4–12](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L4-L12>) · [After · src/evidence.mjs L20–27](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L20-L27>)

## The supplied changes show source observations but no PR or CI selection

**Human question** Is this source-first increment intended to be followed by the PR, CI and demonstration work within the frozen goal?

*unclassified* · An operator cannot establish from these excerpts that the requested PR-head recheck, bound Actions checks or PR 12 demonstration are available.

**Goal** Leaves the requested CI observation and demonstration portions unaccounted for in the supplied changes. [L4](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L4), [L5](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L5), [L6](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L6)

**Uncertainty** The scope is changed excerpts and recorded observations; unchanged dependencies and work outside this packet are unassessed. The recorded CI and review observations do not establish these features or behavioural acceptance.

[After · scripts/inspect.mjs L7–19](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/scripts/inspect.mjs#L7-L19>) · [After · src/inspect.mjs L23–25](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/inspect.mjs#L23-L25>) · [After · README.md L79–79](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/README.md?plain=1#L79-L79>)

## Operating instructions move the current task to M1c

*authority* · Future work is directed toward read-only source and CI observations while review evidence, demonstration and apply remain separate.

**Goal** Restates the slice and its authority boundaries. [L1](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L1), [L6](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L6)

**Uncertainty** The policy statement does not establish what the implementation delivers.

[Before · AGENTS.md L29–29](<https://github.com/ajfisher/wayline/blob/4af06ef0f5cd0ad707f16a061721447f35f1a426/AGENTS.md?plain=1#L29-L29>) · [After · AGENTS.md L29–29](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/AGENTS.md?plain=1#L29-L29>)

## Inspector accepts explicit source ranges and an optional commit

*contract* · Users can request up to eight source observations and pin one full SHA; invalid argument combinations fail invocation.

**Goal** Adds an opt-in entry point for commit-bound source inspection. [L1](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L1), [L3](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L3), [L5](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L5)

**Uncertainty** The early return preserves the collected default report at this entry point; unchanged dependencies and preview behaviour are not assessed.

[After · scripts/inspect.mjs L7–19](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/scripts/inspect.mjs#L7-L19>) · [After · src/inspect.mjs L5–13](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/inspect.mjs#L5-L13>)

## Source resolution verifies a literal committed regular-file blob

*behaviour* · A report can identify a blob and validate an inclusive range without exposing its contents; missing, unsupported and mismatched inputs receive distinct outcomes.

**Goal** Implements bounded local object and range inspection. [L3](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L3), [L5](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L5)

**Uncertainty** Resolution is limited to SHA-1 commits and UTF-8 blobs of at most 128 KiB; local verification does not prove publication.

[After · src/source-evidence.mjs L33–64](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L33-L64>) · [After · src/source-evidence.mjs L65–97](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L65-L97>) · [After · src/git.mjs L3–10](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/git.mjs#L3-L10>)

## Opt-in reports separate source evidence dimensions

*contract* · Reviewers can see source identity and freshness without treating local provenance as publication, execution or behavioural acceptance.

**Goal** Keeps source binding, freshness, provenance, execution and correspondence distinct in versioned and human output. [L4](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L4), [L6](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L6)

**Uncertainty** The cited report dimensions apply to source observations; they do not establish CI evidence collection.

[After · src/source-evidence.mjs L39–42](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L39-L42>) · [After · src/evidence.mjs L27–42](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L27-L42>)

## Synthetic tests exercise source identity and report boundaries

*routine* · Reviewers have examples covering dirty files, historical commits, unsupported inputs, head drift and output handling.

**Goal** Adds offline synthetic coverage for the source portion of the goal. [L3](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L3), [L5](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L5), [L6](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L6)

**Uncertainty** Test definitions and the recorded CI success do not establish complete coverage or prove behavioural correspondence.

[After · tests/source-evidence.test.mjs L15–43](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/tests/source-evidence.test.mjs#L15-L43>) · [After · tests/source-evidence.test.mjs L60–78](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/tests/source-evidence.test.mjs#L60-L78>) · [After · tests/source-evidence.test.mjs L104–124](<https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/tests/source-evidence.test.mjs#L104-L124>)

## Evidence and coverage

- GitHub Actions recorded a successful pull\_request run for checks.yml on the selected head \(workflow 392308488, run 43001987312, attempt 1\). The tested tree and collection completeness are unknown. [Record](https://github.com/ajfisher/wayline/actions/runs/43001987312/attempts/1)
- The Codex App summary reported a completed review with no findings on the selected head \(comment 6793130847, updated 2026-11-11T10:17:28Z\). Its later editor and coverage of other review records are unverified. [Record](https://github.com/ajfisher/wayline/pull/15#issuecomment-6793130847)

Changed regular-file excerpts and recorded observations only. Unchanged dependencies, runtime behaviour, required checks and behavioural acceptance are unassessed.

The assessor declared the changed spans assessed on 11 of 11 paths. The packet cropped unchanged context on 6 paths and omitted 0 entire file versions.


<details><summary>All changed paths and context limits</summary>

Omitted numbered ranges below are unchanged lines outside the excerpt. An omitted whole side has its own reason.

- AGENTS.md · assessed. Milestone and authority update assessed; unchanged outer line cropped. · before omitted L33–33 / after omitted L33–33
- README.md · assessed. Source-first status and usage documentation assessed; routine wording updates included. · before omitted L1–1 / after omitted L1–1
- docs/implementation/m1c.md · assessed. New source observation contract assessed alongside implementation; routine usage examples included.
- docs/protocol/m1-profile.md · assessed. Routine milestone status update; unchanged remainder cropped. · before omitted L7–46 / after omitted L7–46
- scripts/inspect.mjs · assessed. Source and commit arguments and the absence of PR selection in the supplied entry point assessed.
- src/evidence.mjs · assessed. Source freshness, versioned evidence and human rendering assessed.
- src/git.mjs · assessed. Shared local Git setup and transport restrictions assessed; unchanged outer lines cropped. · before omitted L103–127 / after omitted L108–132
- src/inspect.mjs · assessed. Opt-in integration and report rendering assessed; unchanged outer line cropped. · before omitted L29–29 / after omitted L41–41
- src/process.mjs · assessed. Routine raw-output support for blob verification assessed; unchanged outer lines cropped. · before omitted L1–38, L112–113 / after omitted L1–38, L113–114
- src/source-evidence.mjs · assessed. Locator validation, bounded object resolution and source evidence outcomes assessed.
- tests/source-evidence.test.mjs · assessed. Routine synthetic source tests assessed as examples, not as proof of complete coverage.

</details>
