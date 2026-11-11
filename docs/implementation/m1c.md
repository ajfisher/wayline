# M1c: source and CI observations

This slice of [issue #4](https://github.com/ajfisher/wayline/issues/4) is tracked in [#14](https://github.com/ajfisher/wayline/issues/14). It extends the existing inspector on request. Default inventory and M1b previews are unchanged. Review evidence, the Market Radar demonstration, and the broader research record model are outside this slice.

## Source observations

```sh
node scripts/inspect.mjs . --offline --source src/inspect.mjs:1-6
node scripts/inspect.mjs . --offline --source src/inspect.mjs:1-6 --commit d6132ed75ee928e0cd0f442d1c9dba96dbb0d13f --json
```

Repeat `--source` for up to eight explicit `path:start[-end]` references. Paths are literal, repository relative and POSIX; lines are 1-based and inclusive. The default evidence subject is the initial local HEAD. `--commit` pins a full lowercase SHA-1 commit already available in local Git, independently of the checkout and base ref. A final HEAD read establishes the comparison; valid older observations are stale, and an unavailable comparison leaves freshness unknown.

Source resolution reads the exact committed regular-file blob, verifies its object ID, and bounds the requested range against the UTF-8 text (up to 128 KiB, LF/CRLF, with or without a final newline). It ignores replacement objects and working-tree edits. It does not follow symlinks or gitlinks, apply filters, fetch missing objects, run target code or expose source bytes. Verified source provenance means local Git object resolution; an origin label alone does not prove publication to GitHub.

Opt-in JSON adds an `evidence` version-1 object containing the selected subject, initial/rechecked comparison, and source observations. Each has independent validation, resolution, binding, freshness, execution, provenance and correspondence. An out-of-range reference is missing, missing local objects are unavailable, and non-text blobs are unsupported. Source has no execution outcome, and correspondence remains unknown. The report's `metadata` contains elapsed collection time and zero model calls/cost. Exit codes still describe inspector invocation/diagnostics; they do not evaluate evidence acceptance.
