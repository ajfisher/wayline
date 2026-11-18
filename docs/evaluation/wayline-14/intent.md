Part of #4, after merged M1b. Implement the authorised source/check slice through the existing opt-in Wayline inspector. Review evidence and the Market Radar demonstration remain separate work.

- Resolve explicit source ranges from a full local Git commit and literal regular-file blob. Report object identity and range, with no source bodies, target scripts, fetches or writes.
- Use a PR to select and recheck its GitHub-reported head, with an optional pinned commit for historical observations. Bind GitHub Actions checks to repository, head, check ID, producer, workflow, run and attempt. Keep freshness, binding, provenance and execution separate; never infer requiredness, which tree was tested, or behavioural correspondence.
- Bound/recheck mutable collection; distinguish stale, mismatched, unavailable/incomplete, failed and pending evidence. Default inspection and preview behaviour remain unchanged.
- Run offline synthetic tests and demonstrate human and versioned JSON output on Wayline PR #12 with an exact SHA. Keep reports read-only, with zero model calls, no enforcement or new credential scopes.

Deliver through scoped PRs with architecture/intent review and passing CI and Codex review on each current head.