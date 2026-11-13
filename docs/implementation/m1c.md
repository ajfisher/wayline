# M1c: source and CI observations

This slice of [issue #4](https://github.com/ajfisher/wayline/issues/4) is tracked in [#14](https://github.com/ajfisher/wayline/issues/14). It extends the existing inspector on request. Default inventory and M1b previews are unchanged. Review evidence, the Market Radar demonstration, and the broader research record model are outside this slice.

## Source observations

```sh
node scripts/inspect.mjs . --offline --source src/inspect.mjs:1-6
node scripts/inspect.mjs . --offline --source src/inspect.mjs:1-6 --commit d6132ed75ee928e0cd0f442d1c9dba96dbb0d13f --json
```

Repeat `--source` for up to eight explicit `path:start[-end]` references. Paths are literal, repository relative and POSIX; lines are 1-based and inclusive. Without `--pr`, the default evidence subject is the initial local HEAD. `--commit` pins a full lowercase SHA-1 commit independently of the checkout and base ref; source resolution needs the object already in local Git. A final HEAD read establishes the comparison; valid older observations are stale, and an unavailable comparison leaves freshness unknown.

Source resolution reads the exact committed regular-file blob, verifies its object ID, and bounds the requested range against the UTF-8 text (up to 1 MiB inclusive, LF/CRLF, with or without a final newline). It ignores replacement objects and working-tree edits. It does not follow symlinks or gitlinks, apply filters, fetch missing objects, run target code or expose source bytes. Verified source provenance means local Git object resolution; an origin label alone does not prove publication to GitHub.

Larger blobs are rejected before Wayline requests their contents. `SOURCE_BLOB_TOO_LARGE` reports `blobSize.bytes` and `blobSize.limitBytes` in JSON and the human views; the requested range remains unvalidated. Eight concurrent references can accept up to 8 MiB of blob payload, in addition to buffering, decoding and subprocess overhead. Line counting uses no per-line array, and each command retains its five-second deadline and combined 2 MiB output cap. This limit does not change working-tree inventory reads.

Opt-in JSON adds an `evidence` version-1 object containing the selected subject, initial/rechecked comparison, and source observations. Each has independent validation, resolution, binding, freshness, execution, provenance and correspondence. An out-of-range reference is missing, missing local objects are unavailable, and non-text blobs are unsupported. Source has no execution outcome, and correspondence remains unknown. The report's `metadata` contains elapsed collection time and zero model calls/cost. Exit codes still describe inspector invocation/diagnostics; they do not evaluate evidence acceptance.

## GitHub CI observations

Add `--pr NUMBER` to select a pull request in the checkout's `github.com` origin. The inspector collects checks for the provider-reported PR head, or for a separate `--commit` pin compared with that head. The local checkout remains a separate inventory. Unavailable PR metadata leaves the default subject unknown; an explicit pin can still resolve local source. `--offline` makes no GitHub requests. Fork PRs and non-Actions checks remain unsupported for full CI binding.

The adapter uses existing `gh` credentials and GET only. It joins [check runs on the selected SHA](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference) to [Actions workflow runs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository) and their [all-attempt jobs](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run). Full binding requires the same repository ID, head, suite, workflow ID/path, workflow run, job's explicit attempt and exact check-run link. The built-in `github-actions` app ID is calibrated against Wayline PR #12. Names and URLs are display data; the job link's check ID is parsed, and no payload URL is fetched. The report retains status/conclusion separately from execution, and leaves unsupported producers unverified. It collects no logs, annotations or source bodies.

The report rechecks the selected PR identity, base and head, and the normalized check, workflow and job records before describing evidence as current. An old head or an earlier attempt of the **same run** is stale; independent runs remain distinct. A moving or incomplete snapshot leaves currentness unknown unless a bound older head/attempt is established. Source and CI use the same pinned subject, without replacing it when the PR moves. Two reads are a consistency check, not an atomic GitHub snapshot. `checks.state: complete` refers to the bounded collection; it says nothing about whether each result resolves, ran, passed or is required. An empty listing says only that no check records were observed in that scope.

Lists accept at most three pages of 30 check runs or jobs and eight workflow runs for the commit. If a limit, timeout, inaccessible page, count drift or duplicate identity prevents complete collection, the report keeps any bounded observations and explains the gap. Commands use the existing five-second/2 MiB subprocess limit. Refresh does not retry a changing snapshot. No model, target execution, writes, scope changes or gate is involved.

## Real Wayline example

Run from a checkout containing [the pinned head of PR #12](https://github.com/ajfisher/wayline/tree/d6132ed75ee928e0cd0f442d1c9dba96dbb0d13f) with existing read access. Omit `--json` for the human view.

```sh
node scripts/inspect.mjs . --base main --pr 12 \
  --commit d6132ed75ee928e0cd0f442d1c9dba96dbb0d13f \
  --source .github/workflows/checks.yml:1-10 --source src/inspect.mjs:1-6 --json
```

The sample resolves both source ranges and finds `lint`/`test` in two Actions runs on that SHA: [41288475916](https://github.com/ajfisher/wayline/actions/runs/41288475916) and [41288476371](https://github.com/ajfisher/wayline/actions/runs/41288476371), both attempt 1. GitHub reported no direct PR association for these runs; their association is to the selected commit. With GitHub's [`pull_request` checkout behaviour](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request), that does not establish the tree actually tested. The observations do not establish behavioural correspondence or gate status.
