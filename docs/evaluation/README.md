# Consequential-change evaluation

[Issue #26](https://github.com/ajfisher/wayline/issues/26) prepares an independent comparison for [experiment #18](https://github.com/ajfisher/wayline/issues/18). Measure how many consequential changes a candidate identifies, how many it explains with relevant source, and what work a human still needs to reach a defensible decision.

On cli-truncate #19, AJ found a change worth inspecting but had to open the upstream PR for the example that explained it. The next trial, pretty-bytes #88, gives the assessor a separate link for the expected behaviour and lets it choose where to inspect first. [Reviewed cli-truncate screen and feedback](cli-truncate-19/README.md) · [Next opening screen](pretty-bytes-88/opening-screen.md)

## AJ’s independent pass

AJ completed this pass on 5 December 2026. The case findings record the review sequence, his experience using the report and the open measurements. For an independent repeat, use the one-page guide before opening the findings. [Review findings](wayline-14/pr-15/findings.md) · [Human review guide](wayline-14/review-pr-15.md)

## Frozen first case

The [manifest](wayline-14/case.json) records the exact observed [issue #14 body](wayline-14/intent.md), its SHA-256, the title and GitHub identity. REST returned the same creation and update timestamps. GraphQL returned no visible edits and no last-edited time on 13 November 2026 UTC. GitHub exposes no immutable original issue revision or complete audit of unavailable edits. Treat the frozen body as the observed revision. There were no issue comments at capture. The implementation baseline is the merged M1b tree from #12. The issue did not name a base SHA. The #12 merge before issue creation, the recorded #15 base and its first parent independently place it at the same commit. Keep the manifest and intent bytes unchanged. The intent snapshot has no trailing newline, matching the API response. [Issue #14](https://github.com/ajfisher/wayline/issues/14), [M1b baseline](https://github.com/ajfisher/wayline/commit/4af06ef0f5cd0ad707f16a061721447f35f1a426).

| Comparison | Base | Head | Changed paths |
| --- | --- | --- | ---: |
| `pr-15` | `4af06ef` | `1071eb3` | 11 |
| `pr-16` | `1071eb3` | `348c2a2` | 8 |
| `cumulative` | `4af06ef` | `348c2a2` | 14 |

Each PR contains one commit with the listed base as its parent. GitHub reports both PRs merged at `b7dfd09588a46c472396a399bdda5a63e96cab5e`. Git confirms that merge has the M1b base and the #16 head as parents, and its tree matches #16's head exactly. The cumulative view compares the two endpoint trees. The inventory counts literal paths and disables rename detection. [#15 comparison](https://github.com/ajfisher/wayline/compare/4af06ef0f5cd0ad707f16a061721447f35f1a426...1071eb381dda24fd70860df5861bd33d0d8c4c82), [#16 comparison](https://github.com/ajfisher/wayline/compare/1071eb381dda24fd70860df5861bd33d0d8c4c82...348c2a2654de83362d75539e51aa348a071c502d), [merge commit](https://github.com/ajfisher/wayline/commit/b7dfd09588a46c472396a399bdda5a63e96cab5e).

The same PR #15 diff is available offline in a checkout containing both commits.

```sh
git --no-replace-objects diff --no-ext-diff --no-textconv --no-renames \
  4af06ef0f5cd0ad707f16a061721447f35f1a426 1071eb381dda24fd70860df5861bd33d0d8c4c82 --
```

Optional historical context includes completed successful CI runs (attempt 1, workflow `392308488`) and managed Codex summaries that reported completion with no findings on the pinned PR heads. The summaries were provider-edited and observed at the linked comment IDs. GitHub's run head and the reviewer's reported head describe provenance. Behavioural acceptance and the actual tested tree remain unverified. Review collection and CI evidence completeness are outside this frozen record. [#15 CI](https://github.com/ajfisher/wayline/actions/runs/43001987312/attempts/1), [#15 Codex](https://github.com/ajfisher/wayline/pull/15#issuecomment-6793130847), [#16 CI](https://github.com/ajfisher/wayline/actions/runs/43004571986/attempts/1), [#16 Codex](https://github.com/ajfisher/wayline/pull/16#issuecomment-6793493040).

## Preparing the evaluator files from review notes

The coordinator keeps AJ’s dated notes in a private location outside the assessor’s worktree. Transcribe only the changes AJ identified into a draft copy of the [reference template](wayline-14/reference.template.json). Resolve a file/function or diff line against the pinned before or after commit and map AJ’s goal wording to the frozen intent lines. Ask AJ about ambiguous anchors or judgements. Leave unmentioned paths unreported and preserve declared coverage gaps.

Show AJ the proposed consequences, categories, goal and code lines, uncertainties and coverage in plain language. Record an approved reference with AJ’s name only on explicit approval of that transcription. Retain its exact bytes and SHA-256 privately before sharing the candidate with AJ. A first pass informed by the candidate is useful feedback and does not qualify as a blind reference.

The [PR #15 model run](wayline-14/pr-15/README.md) is complete. For a rerun, give the assessor only the frozen intent, selected PR #15 comparison, manifest digest and authorised diff and observations. Keep human notes, labels, effort records, verdicts and evaluator output out of its input. After the blind pass, record AJ’s comparison decisions in the separate adjudication. A real change identified for the first time in the candidate is `valid-unlabelled`. Keep the approved first pass intact.

## Version 1 records

The examples here are synthetic shapes. Commit IDs use the selected comparison’s full `base` or `head`. A location has inclusive 1-based lines and a literal repository-relative path. Both endpoints can support a claim, including a base-side deletion. An unchanged file may supply context. Paths elsewhere in the stack belong to their own comparison unless present at an endpoint.

```json
{
  "id": "change-a",
  "kind": "contract",
  "consequence": "An absent value now produces a recoverable error.",
  "judgement": "settled",
  "intentLines": [3],
  "sources": [
    { "commit": "<full endpoint SHA>", "path": "src/example.mjs", "startLine": 10, "endLine": 16 }
  ]
}
```

- **Reference.** Add rows like the example to `changes`. Use `behaviour`, `contract`, `assumption`, `invariant`, `authority`, `operation`, `routine` or `unclassified`. Use `settled`, `uncertain` or `disputed` for the judgement. Put the point of dispute or the reason a range is unclassified in `consequence`. Each row links to numbered lines in the frozen intent and has at least one committed source range. Tests use a separately reported `synthetic` reference status.
- **Approval and a deliberate zero.** Approve a worksheet with at least one label or an explicit coverage entry. Approval freezes the bounded pass, including any coverage gaps. To record that you reviewed the whole comparison and found no material changes, set `noMaterialChanges: true`. That acknowledgement can stand on its own. It can also accompany settled routine labels or assessed paths. Material or unresolved labels and declared coverage gaps conflict with that acknowledgement. Keep an unfinished blank worksheet in `draft`.
- **Candidate.** Use `version: 1`, the same `caseSha256` and `comparison`, and a `changes` array with the same `id`, `kind`, `consequence` and `sources` fields. Candidate IDs belong to a separate namespace. Include an empty `sources` array when none was supplied. Split distinct consequences into separate claims before freezing the candidate. Unsupported locators and missing sources remain visible.
- **Coverage.** Either input can include a `coverage` array of `{ "path": "src/example.mjs", "state": "omitted", "note": "outside the supplied diff excerpt" }` entries. Report each changed path at most once as `assessed`, `unclassified` or `omitted`. Give a reason for the latter two. Describe partial coverage as `unclassified` with the affected range in the note. An unlisted path is `unreported`. Counts describe declared path coverage and do not estimate behavioural completeness.
- **Adjudication.** After the blind pass use `version: 1`, `reviewer`, `referenceSha256`, `candidateSha256`, `complete` and `verdicts`. SHA-256 binds the exact files, including whitespace. Judge the consequence against the sources and intent. For a compound or borderline claim, use `uncertain` with a note. Set `complete` only after challenging the entire candidate and checking the frozen labels for misses. The evaluator checks that every claim has a verdict. It preserves any `uncertain` verdict and any reference coverage gaps.

Example verdict inside `verdicts`, linking candidate `c7` to independent label `change-a` and assessing the first source in `c7.sources`:

```json
{
  "claim": "c7",
  "outcome": "matched",
  "label": "change-a",
  "evidence": [{ "source": 1, "outcome": "supports" }]
}
```

Use `matched` for the same settled material consequence even if it is phrased differently. Use `invented` for a reviewed false claim, `routine` for a true routine change (optional routine label), `valid-unlabelled` for a real change missing from the frozen set, or `uncertain` for an unresolved claim. Supply a note for these four outcomes. Several claims may match the same label and earn one material-change credit together. An `uncertain` verdict can list `possibleLabels` to keep related unmatched labels pending. When the uncertainty cannot be scoped to specific labels, omit the list to keep all unmatched labels pending. Judge each cited source as `supports`, `irrelevant` or `contradicts`, or leave its correspondence unjudged. Use `supports` when the marked ranges together are sufficient to establish the stated consequence. Explain relevant but insufficient excerpts in the verdict note.

## Run and read the comparison

Use a local Git object store containing the frozen endpoints. No checkout switch is needed. Run from Wayline with Node 24+:

```sh
shasum -a 256 docs/evaluation/wayline-14/case.json  # caseSha256 for the reference and candidate
shasum -a 256 "$reference" "$candidate"   # paste the two digests into the adjudication
node scripts/evaluate-changes.mjs . docs/evaluation/wayline-14/case.json \
  pr-15 "$reference" "$candidate" "$adjudication"
```

Here `reference`, `candidate` and `adjudication` name your local input files. Omit the last file to check source references and declared coverage before judging the candidate. The script emits JSON on stdout. Exit 2 identifies invalid input or unavailable frozen comparison. Exit 0 means the report was produced. The offline resolver reads only pinned local Git data and emits no source bodies. It uses the existing per-command and 1 MiB text blob limits. Evaluation accepts up to 100 changes per input, eight locators per change, 80 distinct locators overall, 400 changed paths and 1 MiB per input file. Exceeding a limit stops evaluation with a diagnostic.

Read these results together:

- **Material changes.** `matched / total` measures identification within the approved pass’s settled material labels. `sourceSupported / total` counts identified labels for which a matched candidate has at least one adjudicated supporting source, all sources marked supporting resolve, and none was judged contradicting. Read the individual sources for unresolved or irrelevant citations. Pending labels or labels with unverified anchors limit the result. A miss requires completed adjudication and no unresolved claim that could account for the label. Routine, disputed and unclassified labels remain visible. A draft or an approved pass without settled material labels reports `material: null` unless the approved pass explicitly acknowledges no material changes. The acknowledgement appears as `noMaterialChangesAcknowledged: true` with a zero denominator, which has no rate. Path coverage continues to show only per-path declarations.
- **Inventions and disagreements.** Report the count of reviewed inventions alongside the number of submitted rows, pending and uncertain claims, and unique matched labels. The row count describes review workload. Repeated claims can increase it without improving accuracy. `valid-unlabelled` exposes reference omissions for discussion. A category disagreement preserves both categories alongside the human match. Redundant candidates remain visible in the claims.
- **Source and coverage gaps.** Each source includes its Git resolution and independent correspondence. The source-issue counts use candidate claims as the denominator and can overlap. Mechanically unsupported, unavailable, missing citations and unjudged relevance are visible separately. A verified range proves where the text is. The path inventory is replayed before counting declared coverage, and shows unclassified, omitted and unreported paths.

Synthetic tests exercise the scoring and replay checks. The test job checks out full history to verify the real pins and replay the frozen PR #15 report offline. For PR #15, the independent reference is approved. Claim-level accuracy, evidence correspondence and comparative human effort remain unmeasured.

## Optional effort note

For each reference-labelling, ordinary review or assisted-review session, keep a private note. Count approximate active minutes and distinct files or PRs. Exclude interruptions and waiting. Record what evidence you still needed before deciding.

```text
Comparison | Method and order | Prior familiarity | Active minutes
Files and PRs opened | Open questions and missing evidence | Decisions needed | Outcome or stop reason
```

Time spent labelling the reference and time spent reaching a review decision answer different questions. Reviewing the same change twice introduces practice and order effects. Report the observations without a causal claim of time saved. The log is optional and is not collected by the evaluator.
