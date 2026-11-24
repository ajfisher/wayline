# Wayline

Wayline is an experimental, locally installed development control tool for **intent-driven, evidence-backed autonomous software delivery**.

The aim is to coordinate bounded coding-agent work while keeping the original goal, verification evidence, consequential changes and human judgement visible. The inspector supports deterministic init/doctor/plan previews and opt-in commit-bound source and CI observations.

## Deterministic previews

Requires Node 24+ and Git; no runtime dependencies or model calls. Run directly from this checkout:

```sh
node bin/wayline.mjs init /path/to/repository --offline --base main
node bin/wayline.mjs plan /path/to/repository --offline --json
node bin/wayline.mjs doctor /path/to/repository --offline
```

`npm run --silent wayline -- plan /path/to/repository --offline --json` is equivalent. The package declares the `wayline` executable for explicit local installation; nothing installs globally or writes target files automatically. Omit `--offline` for the existing GitHub repository-metadata access probe, which cannot grant authority or block an independent local proposal.

`init` and `plan` share one pure reconciler. The only proposed change is adding `.wayline/config.json` with `{"version":1}`, formatted with two spaces and a final LF. Existing configuration is never modified or migrated. `doctor` reports diagnostics without emitting operations. Blocked and no-op results are distinct; exit 0 is not a health/gate pass. See the [M1b contract and limits](docs/implementation/m1b.md).

## Try the inspector

Requires Node 24+, Git, and optionally an already authenticated `gh` for one GitHub repository-metadata GET. No dependencies to install and no model calls.

```sh
node scripts/inspect.mjs /path/to/repository --base main
node scripts/inspect.mjs /path/to/repository --base main --offline --json
npm test
```

Use `--offline` to make no network request. The inspector never runs target tests/scripts, installs files, changes GitHub state or publishes a gate. An exit code of zero means a report was produced, not that repository controls passed. See the [M1a report contract, diagnostics and limitations](docs/implementation/m1a.md).

Add `--source path:start[-end]` for committed ranges, `--pr NUMBER` for GitHub CI checks on a PR head, and optionally `--commit <full-sha>` to pin the subject. The human report and `--json` distinguish what resolved, what ran, and what is current. See the [real Wayline PR example](docs/implementation/m1c.md#real-wayline-example).

Add `--reviews` with `--pr` for a review overview with change distribution, starting files, observed checks and reviews, and explicit unknowns. `--html` emits a responsive, self-contained report with expandable complete file listings and evidence history, for example `node scripts/inspect.mjs . --pr 5 --reviews --html > /tmp/wayline-review.html`. Line measurement uses Git 2.41+. See [review observations and examples](docs/implementation/m1c-reviews.md).

## Development checks

Install the pinned development tools with `npm ci --ignore-scripts`. The inspector itself still has no runtime dependencies.

```sh
npm run lint       # Check all JavaScript, including scripts and tests
npm run lint:fix   # Apply ESLint's automatic fixes; review the diff
npm run check      # Lint, then run the serial resource-guarded tests
```

The flat ESLint configuration uses recommended correctness rules and Stylistic conventions: two-space indentation, single quotes, semicolons and explicit control-flow braces. CI reports lint and tests separately; warnings fail lint. EditorConfig supplies matching whitespace defaults. Development checks apply to Wayline, not repositories it inspects.

`make lint`, `make lint-fix`, `make test` and `make check` provide the same commands; Make targets run serially. Use `make hooks` once per checkout to opt into the tracked pre-commit hook. Installation preserves existing Git hooks or `core.hooksPath` and declines shared linked-worktree configuration; integrate manually in those cases. Nothing installs hooks during `npm ci` or inspector use.

The [opt-in planning performance case](docs/implementation/m1b.md#planning-performance-and-remaining-boundary) measures the full preview path with 30,000 synthetic tracked files. Default checks skip that fixture. Large manifests still fail closed at the existing discovery limits; M1b does not claim general large-repository scalability.

The hook runs lint without fixing or staging files. It rejects unstaged or untracked JavaScript/tooling inputs (even ignored inputs outside `node_modules`), so the checked files match the index; stage, stash or remove those inputs first. It does not run tests: use `make check` before pushing. Hooks provide local feedback; CI checks the committed tree. To disable this setup, run `git config --local --unset core.hooksPath` only if its value is still `.githooks`.

## Start here

- [Project intent and scope](docs/intent.md)
- [Initial 3FC and Timesheets comparison](docs/extraction-map.md)
- [M0 Codex hand-off brief](docs/m0-codex-brief.md)
- [Agent operating instructions](AGENTS.md)
- [M0 discovery issue](https://github.com/ajfisher/wayline/issues/1)
- [Notion research and decision hub](https://app.notion.com/p/3ff689c618c180f7baabe9d9b266c3ef)

## M0 proposal for review

- [Implementation extraction map](docs/research/extraction-map.md)
- [v0 protocol proposal and unresolved decisions](docs/protocol/v0-proposal.md)
- [Smallest useful M1 implementation profile](docs/protocol/m1-profile.md)
- [Typed evidence references](docs/protocol/evidence-refs.md)
- [Synthetic fixtures](docs/fixtures/README.md)
- [Evaluation and M1 proof plan](docs/research/m0-evaluation-plan.md)

These are proposals and future test cases, not implemented runtime guarantees.

## Intended first pilot

Use [Market Radar spike](https://github.com/Tetratherix/market-radar-spike) in observation mode. Use 3FC and Timesheets as historical evaluation cases before extracting shared enforcement mechanics. Repo-specific product code, secrets and confidential data stay in their owning repositories.

## Status

M1a discovery and M1b deterministic previews are implemented under [issue #4](https://github.com/ajfisher/wayline/issues/4). M1c adds read-only [source and CI](https://github.com/ajfisher/wayline/issues/14) and [review](https://github.com/ajfisher/wayline/issues/19) observations. The opt-in consequential-change experiment assesses frozen PR #15 against its original goal. M1d remains separate. No apply, daemon, autonomous merge, production deployment or review policy enforcement is implemented here. [Human review guide](docs/evaluation/wayline-14/review-pr-15.md) · [Replay the experiment](docs/evaluation/wayline-14/pr-15/README.md)
