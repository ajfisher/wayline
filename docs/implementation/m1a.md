# M1a repository inspector

Implements only the first stage of [issue #4](https://github.com/ajfisher/wayline/issues/4). The library `inspectRepository(directory, options)` and development entry point `node scripts/inspect.mjs` discover repositories and diagnose gaps. No init/doctor/plan previews, evidence resolvers, new gate, adoption demonstration or target-repository writes belong to this PR.

## Invocation and read boundary

```sh
node scripts/inspect.mjs /path/to/repo --json --offline --base main
```

Omit `--json` for a concise human report. Omit `--offline` to probe existing GitHub access with one `gh api --method GET` to the origin's github.com repository metadata. No scopes are requested. A successful GET proves only that metadata endpoint was accessible, not checks/reviews/settings access or any control's enforcement. No issue bodies, partner data or target source bodies are exported.

All Git inventory commands run at the resolved repository root, even when invoked from a nested directory. HEAD and an optional local `--base` ref are immutable commit IDs; default base is local `refs/remotes/origin/HEAD`. Missing base remains unknown: no fetch or guessed branch. Guidance, workflows, policies, QA/spec/intent pointers and script names are **working-tree inventory**, including tracked deletions and untracked candidates, not source evidence bound to HEAD. Dirty state is reported separately.

Commands use argument arrays with no shell, cleared inherited Git context, no optional index locks and disabled fsmonitor. Because Git status can execute clean/process filters, any configured such filter or uncertain filter discovery makes dirty state unsupported/unknown; no status command runs. Nested submodule dirty state is not inspected. Nothing runs target package scripts, hooks or workflows. Local Git/gh calls own a process group, a five-second deadline and a combined 2 MiB output cap; termination and group cleanup must complete before a successful result. Catchable owner interruption and normal exit kill owned groups; forced SIGKILL/host failure cannot run cleanup handlers.

File reads reject symlinks, non-files, traversal and files over 128 KiB; unreadable items remain diagnostic/preservation constraints. Terminal control characters are escaped. Discovery uses Git's tracked/non-ignored file list plus common root guidance/config and the workflow directory, even if ignored. It is deliberately heuristic: arbitrary custom tooling and nested ignored files may remain undiscovered. No directory traversal of dependencies or private datasets. This is not a transactional filesystem snapshot against hostile concurrent path replacement; atomic evidence binding/refresh is not claimed in M1a.

## Version 1 report

`version: 1` identifies this **inspection report**, independently of the future evidence grammar. `inspection` contains deterministic substantive data; `metadata` contains observation time, elapsed collection milliseconds and zero model calls/cost.

| Field in inspection | Meaning |
| --- | --- |
| repository | Resolved root, Git branch/head/base, dirty flag (null when unknown), supported origin identity. Null if the working tree cannot be located/read. |
| configuration | `.wayline/config.json` path, observed state and integer version if readable. Version 1 is recognised; only the JSON envelope/version is inspected, not future configuration settings or authority. Absence does not prevent inspection. |
| inventory | Sorted path/roles/state/digest entries; package script **names**, never commands. `preserve` marks existing or tracked controls, including inaccessible/deleted tracked files. |
| intentPointers | Deduplicated existing GitHub issue/PR and relative Markdown pointers found in guidance/intent documents. Targets are not fetched or proved to exist. |
| github | Repository-metadata access state, endpoint scope and observed HTTP status. No evidence results or mutation permissions. |
| diagnostics | Stable code, severity, explicit state, optional path and explanation. No raw command stderr or credential-bearing remote URL. |
| limitations | Explicit bounds preventing an inventory/access report from implying acceptance or gate pass. |

File states distinguish present, absent, denied, unavailable and unsupported. Malformed Wayline JSON is invalid; unknown config versions are unsupported without migration. Missing config is informational; unreadable controls/config are errors. No readable CI/guidance produces an unknown diagnostic, not a claim of absence or optionality. HTTP 401/403 is denied; ambiguous private-repository 404, network/credential/tool failure or malformed/mismatched metadata is unavailable. Offline access is not-requested. A readable repository does not imply permission to inspect every other endpoint.

Terminal output includes labelled intent-pointer and package-script-name sections in the report's stable order. Pointers show source, type and target, with targets explicitly unverified; scripts show names only and are not executed. Empty sections retain uncertainty about discovery/readability. Repository-controlled text in both sections uses the same control-character escaping as the rest of the terminal report. No command bodies are printed.

Exit 0 means a report was generated without error-severity diagnostics, **not healthy/passing controls**. Exit 1 includes error diagnostics (for example unreadable repository or invalid config). Exit 2 means invalid invocation or unexpected collection failure. GitHub access warnings can coexist with a useful local inventory. JSON output is written directly by the Node entry point; `npm run --silent inspect -- ... --json` also suppresses npm's command preamble.

## Tests and resource ownership

`npm test` runs offline synthetic repositories and mocked GitHub responses, serialized through `scripts/test.mjs`. Node 24+, Git and macOS/Linux process-group/ps support are required. No installation is needed. The wrapper refuses to start without process visibility or when its per-workspace lock exists. It monitors the worker group/descendants and supervisor under 4 GiB RSS, stops rapid growth or 15 seconds of no progress, imposes a two-minute ceiling, honours output backpressure and verifies cleanup before releasing the lock. Do not bypass it with parallel raw tests.

Focused validation: `npm test -- tests/adapters.test.mjs --test-name-pattern=deadline`. A resource/cleanup failure preserves group/RSS/progress evidence and leaves a lock when cleanup cannot be verified; investigate before retrying.

The first 30 tests passed. A new timeout regression then exposed that Node's execFile does not forward detached to its internal spawn. The supervisor stopped the quiet group 62185 (peak 218,784 KiB), observed exit 1 and verified it empty; an independent process listing found no remaining workers. The bounded correction uses spawn and owns the group directly. A wrapper flag-ordering issue was also corrected so filters precede test paths. The single regression (group 65634), full adapter file (65733) and subsequent full suite were validated sequentially, with observed exits and group cleanup. No memory abnormality or unkillable process occurred. Final PR evidence records the latest counts/head and CI review receipt.

Local architecture, engineering and code/test quality reviewers were read-only. Their concrete findings were target Git filter execution, subdirectory discovery, command timeout ownership, terminal escape output and detached commands surviving owner interruption. Each has a focused regression; all three reviewers reported no remaining material issue in their focused rechecks. Catchable owner-interruption cleanup passed separately (group 72563) before the complete 33-test suite (72835, peak 233,520 KiB); both exited 0 with empty groups. A further conservative filter-query cleanup case is included in final validation. Current-head CI and external Codex review evidence is recorded in the PR. No M0 exception/transition fixture is a release gate.

Final pre-PR local validation: 34 tests passed in 2.7 seconds (group 78827, peak 203,600 KiB), actual exit 0 and verified empty group. Local documentation links/anchors, diff whitespace and unchanged M0 JSON fixtures passed. A separate read-only Wayline self-inspection returned GitHub repository-metadata HTTP 200 in about 0.5 seconds, with dirty state and missing configuration explicit; that does not establish checks/reviews/settings access. The adoption demonstration remained outside this stage.

The first Ubuntu CI run completed normally with two fixture failures: runner-global LFS filters correctly made production dirty state unknown, while the synthetic filter-free cases expected true/false. Test Git adapters now explicitly exclude system/global configuration while retaining local fixture configuration, including hostile local filter cases. Production behaviour is unchanged. CI group 2288 exited and was verified empty at 207,356 KiB; no workflow was retried before diagnosing the mismatch.

The [terminal-output review comment](https://github.com/ajfisher/wayline/pull/5#issuecomment-6333920934) identified structured fields omitted by the human renderer at `da7956f25c1a0ea76fccada42706bbec832bfca2`. The correction changes rendering only: existing synthetic tests now assert labelled pointers, names, ordering, empty states, escaping and command-body exclusion. The focused known-repository regression (group 348), complete inspection file (878, 19 tests) and full suite (6736, 34 tests, 1.7 seconds, peak 231,536 KiB) passed sequentially with actual exit 0 and verified empty groups. A read-only QA recheck reported no findings. Discovery, structured JSON, read-only boundaries and M1b–M1d scope are unchanged; final current-head CI/review status belongs in the PR.
