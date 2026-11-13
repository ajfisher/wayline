# M1c: independent review observations

[Issue #19](https://github.com/ajfisher/wayline/issues/19) extends [source and CI inspection](m1c.md) with opt-in review evidence. Without `--reviews`, the existing inspector and `init`, `doctor` and `plan` behave as before.

```sh
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5 --json
node scripts/inspect.mjs . --pr 5 --reviews --source src/inspect.mjs:1-5 --html > /tmp/wayline-review.html
```

Use `--commit` with a full SHA to pin the selected subject. The report distinguishes the selected commit, the PR head/base sampled and rechecked, and the commit each review names. `--html` and `--json` are alternative stdout formats. HTML has no script, remote assets or server. `--offline` makes no GitHub calls; source pins can still resolve locally.

## What to inspect

Start with open threads, changes requested and collection gaps. An empty CI collection leaves execution coverage unknown. Review completion, actor provenance, SHA currency, findings and behavioural correspondence are separate. A formal `COMMENTED` review is commentary; `APPROVED` records a GitHub action. A different actor account does not establish independence beyond that identity. Dismissed or edited formal reviews are retained without a current assertion. Thread resolution records GitHub state and, where available, the resolver; it does not establish remediation or settle a dispute. Original and remapped anchors and parent review commits are distinct.

The briefing groups the local path comparison from the unique merge base to the selected PR head. It shows additions, modifications, deletions and other path changes by area, with known control/intent paths and exact-path links to review threads, committed source ranges and bound workflow checks. A path match is navigation, not evidence that a finding applies to the new code. Unlinked threads remain visible. A different historical pin has no established historical base; the report withholds that comparison. Renames appear as addition/deletion. The terminal lists the first 40 captured paths in area order and shows omitted counts. Roles and links do not affect selection; HTML and JSON retain all captured paths (up to 400).

## Provenance and bounds

Existing `gh` credentials read [issue comments](https://docs.github.com/en/rest/issues/comments#list-issue-comments). Fixed [GraphQL queries](https://docs.github.com/en/graphql/guides/forming-calls-with-graphql) read formal reviews, edit metadata and threads; POST is the transport for these read-only operations. Cursors are data, and comment links are built from validated IDs. The adapter reads at most three pages per connection (30 issue comments or 20 formal reviews/threads per page), and up to eight comments per thread. Missing roots, partial connections, count or identity inconsistencies and errors leave gaps. Two bounded reads compare record identities and body digests before rechecking PR identity/head/base; this is not an atomic snapshot. Reports keep short plain-text review/finding excerpts and IDs without raw payloads.

The calibrated `github.com` Codex v1 adapter checks the expected bot account and App ID 1144995, exact PR scope, format and timestamps. An unedited clean receipt preserves its submitted SHA prefix. A unique receipt within five seconds before the same-commit managed summary update, with completed code review and both finding flags false, corroborates the reported clean outcome. This timing is a conservative correlation, not a run ID or proof of repository-wide prefix uniqueness. A mutable summary is an App-origin status report; its later editor is not independently authenticated. A running, contradictory, missing or ambiguous summary cannot corroborate a clean receipt. Review state does not override CI or threads and grants no authority.

## Live Wayline examples

- [PR #5](https://github.com/ajfisher/wayline/pull/5) at `7159427e9a6628f45aa7a3932ac71d313cdddd60`: [receipt 6374272803](https://github.com/ajfisher/wayline/pull/5#issuecomment-6374272803) reports prefix `7159427e9a` and equal creation/update time `2026-10-23T20:38:43Z`. The [managed summary 6329492066](https://github.com/ajfisher/wayline/pull/5#issuecomment-6329492066) records completion and no findings at the full head, updated `20:38:45Z`. The [earlier-head review request](https://github.com/ajfisher/wayline/pull/5#issuecomment-6374247527) documents a nonterminal review against `da7956f25c1a0ea76fccada42706bbec832bfca2`; the current summary does not retain that old revision.
- [PR #3](https://github.com/ajfisher/wayline/pull/3) at `486ffe11247a4bc01a35b7fc99d963273962cc03`: [finding 4323919281](https://github.com/ajfisher/wayline/pull/3#discussion_r4323919281), from review `5583769079` at `5aaad1ba5f171365382af12028003f66b261fd72`, is in a resolved, outdated thread. Its disposition and remediation stay unverified alongside the current-head Codex evidence.

The inspector makes no model calls or target writes. It reports observable review relationships; consequential-change assessment and human-effort measurement are [issue #18](https://github.com/ajfisher/wayline/issues/18).
