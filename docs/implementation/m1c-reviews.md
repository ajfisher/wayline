# M1c: independent review observations

[Issue #19](https://github.com/ajfisher/wayline/issues/19) extends [source and CI inspection](m1c.md) with opt-in review evidence. Without `--reviews`, the existing inspector and `init`, `doctor` and `plan` behave as before.

```sh
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5 --json
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5 --html > /tmp/wayline-review.html
```

Use `--commit` with a full SHA to pin the selected subject. The report distinguishes the selected commit, the PR head/base sampled and rechecked, and the commit each review names. `--html` and `--json` are alternative stdout formats. HTML has no script, remote assets or server. `--offline` makes no GitHub calls; source pins can still resolve locally.

## What to inspect

The overview leads with change size and purpose distribution, then offers starting files ordered by measured additions plus deletions, with filename ordering breaking ties. It shows four starting files on desktop and two on phones, with an explicit link to the complete listing. A separate list of up to three policy and configuration touchpoints keeps small control changes discoverable. Every purpose category appears, including those with unknown line measurements.

Observed CI and reviews sit alongside the distribution on desktop and follow the short starting list on phones. An empty CI collection leaves execution coverage unknown. A provider-reported cancellation remains visible alongside the execution assessment. Collection gaps and an unconfirmed current head are exposed before positive observations. The overview states that behavioural correctness remains unassessed.

The complete file listing, technical evidence and repository inventory are expandable HTML sections. File links open committed content at the selected head, or the local merge base for deletions. The original PR and its live diff are separate navigation links. The terminal provides the concise overview. JSON retains the complete structured observations.

The detailed evidence retains review completion, actor provenance, commit currency, findings and behavioural correspondence. A formal `COMMENTED` review is commentary. `APPROVED` records a GitHub action. A different actor account does not establish independence beyond that identity. Dismissed or edited formal reviews are retained without a current assertion. Thread resolution records GitHub state and, where available, the resolver. Remediation remains unverified. Original and remapped anchors and parent review commits are distinct.

### Change summary

[Issue #21](https://github.com/ajfisher/wayline/issues/21) measures the local committed change from the unique local merge base of GitHub's reported base and selected PR head to that head. The report identifies all three commits and compares the local path count with GitHub's file count when available. Matching counts establish count agreement. A mismatch or change in the reported count, truncated output or unsupported path encoding makes the path comparison incomplete. A different historical pin requires an established historical base before Wayline can compare it. Renames appear as a deletion and an addition, which can differ from GitHub's file count.

Each path has one primary purpose. The ordered path and filename rules recognise tests and fixtures first, followed by explicit policy or intent candidates, CI and infrastructure, images, design assets, scripts, configuration, documentation and source code. Unmatched paths stay unclassified. Existing role tags remain available separately. Decision-record paths such as `docs/decisions/`, `docs/architecture/decisions/` and `adr/` are candidates for inspection. The report leaves the underlying decision and its impact unassessed.

The summary shows measured additions and deletions and how many captured paths have unknown line counts. Shares use the reported measured additions as their denominator. Line measurement uses Git 2.41+ with the empty tree as the attribute source and local object sizes checked before `--numstat`. It uses Git's text/binary detection on committed blobs and withholds counts for symlinks, submodule pointers, oversized blobs, incomplete inventories and unavailable measurements. Local `info/attributes` is checked before and after measurement. When observed or unreadable it prevents measurement because it can override the attribute source.

Each Git command retains the existing five-second and 2 MiB combined-output bounds. The line pass preflights at most 400 paths, with a 2 MiB limit per eligible blob and 32 MiB across selected blob pairs. External diff commands, text conversion, filters and network fetches are disabled or avoided for the comparison. The inspector keeps the local path inventory if the line pass fails.

Selected file ranges are files and line numbers explicitly selected when generating the report. A separate disclosure shows how many requested ranges were located at the selected commit. Their relevance to the intended behaviour remains unassessed. The detailed evidence keeps source requests, review comments and CI checks for workflow definitions distinct.

HTML and JSON retain every listed file, including unmeasured and unclassified files. JSON keeps `evidence.reviews.footprint.areas` as the file inventory, including the existing association counts and category totals. The overview is a pure projection of those observations and adds no collection or execution authority.

## Provenance and bounds

Existing `gh` credentials read [issue comments](https://docs.github.com/en/rest/issues/comments#list-issue-comments). Fixed [GraphQL queries](https://docs.github.com/en/graphql/guides/forming-calls-with-graphql) read formal reviews, edit metadata and threads; POST is the transport for these read-only operations. Cursors are data, and comment links are built from validated IDs. The adapter reads at most three pages per connection (30 issue comments or 20 formal reviews/threads per page), and up to eight comments per thread. Missing roots, partial connections, count or identity inconsistencies and errors leave gaps. Two bounded reads compare record identities and body digests before rechecking PR identity/head/base; this is not an atomic snapshot. Reports keep short plain-text review/finding excerpts and IDs without raw payloads.

The calibrated `github.com` Codex v1 adapter checks the expected bot account and App ID 1144995, exact PR scope, format and timestamps. An unedited clean receipt preserves its submitted SHA prefix. A unique receipt within five seconds before the same-commit managed summary update, with completed code review and both finding flags false, corroborates the reported clean outcome. This timing is a conservative correlation, not a run ID or proof of repository-wide prefix uniqueness. A mutable summary is an App-origin status report; its later editor is not independently authenticated. A running, contradictory, missing or ambiguous summary cannot corroborate a clean receipt. Review state does not override CI or threads and grants no authority.

## Live Wayline examples

- [PR #5](https://github.com/ajfisher/wayline/pull/5) at `7159427e9a6628f45aa7a3932ac71d313cdddd60`: [receipt 6374272803](https://github.com/ajfisher/wayline/pull/5#issuecomment-6374272803) reports prefix `7159427e9a` and equal creation/update time `2026-10-23T20:38:43Z`. The [managed summary 6329492066](https://github.com/ajfisher/wayline/pull/5#issuecomment-6329492066) records completion and no findings at the full head, updated `20:38:45Z`. The [earlier-head review request](https://github.com/ajfisher/wayline/pull/5#issuecomment-6374247527) documents a nonterminal review against `da7956f25c1a0ea76fccada42706bbec832bfca2`; the current summary does not retain that old revision.
- [PR #3](https://github.com/ajfisher/wayline/pull/3) at `486ffe11247a4bc01a35b7fc99d963273962cc03`: [finding 4323919281](https://github.com/ajfisher/wayline/pull/3#discussion_r4323919281), from review `5583769079` at `5aaad1ba5f171365382af12028003f66b261fd72`, is in a resolved, outdated thread. Its disposition and remediation stay unverified alongside the current-head Codex evidence.

Live change measurements from the same pinned heads:

| PR | Local merge base | Paths and lines | Purpose distribution |
| --- | --- | --- | --- |
| Wayline #3 | `7d6c312d146e77567bbf91f6e1357d77484b8b4a` | 22, +7,439/−1 | 13 fixtures account for +7,024 lines (94% of additions). |
| Wayline #5 | `b891ad22f524c32ee8d4fe57c03adedaddedbc99` | 17, +966/−11 | 5 source, 3 tests, 2 scripts, 4 documentation, 1 workflow, 1 configuration and 1 guidance path. |
| [3FC #241](https://github.com/ajfisher/3fc/pull/241) at `fd306038cf733c37811771c110e4762761e89a6b` | `155b4d8ecc876cc8b060a217a3b3af9a14032003` | 7, +360/−66 | 4 source and 3 test paths, all under `api/`. |

On 3FC #241, four requested source ranges resolved and three changed paths had no same-path links. GitHub reported eight successful checks and [cancelled check 117943310266](https://github.com/ajfisher/3fc/actions/runs/39217072926/job/117943310266). The cancelled check's execution remains unknown.

The inspector makes no model calls or target writes. It reports observable review relationships; consequential-change assessment and human-effort measurement are [issue #18](https://github.com/ajfisher/wayline/issues/18).
