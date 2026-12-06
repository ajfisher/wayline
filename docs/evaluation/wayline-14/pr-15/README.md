# Assessing PR #15 against issue #14

AJ completed the independent first pass and reviewed the generated report on 5 December 2026. The findings record his feedback, the limits of the comparison and the proposed next trial. [Human review findings](findings.md)

For an independent repeat, follow the one-page guide before opening the findings or the report. After approving your own reference, use the report to inspect each proposed consequence alongside the original goal and cited lines. [Human review guide](../review-pr-15.md) · [Human report](report.md) · [Original candidate JSON](candidate.json)

## PR #15 opening screen trial

AJ could scan both lead behaviours and the five shorter findings in the first edit. The friction came after clicking a link. The final hand-edited opening keeps the same seven findings and takes each lead link straight to the decision it names. [Open the final screen](opening-screen.md) · [First edit](https://github.com/ajfisher/wayline/blob/3c65da1123fb0de43556bb21bfe5d3e5669c2ac1/docs/evaluation/wayline-14/pr-15/opening-screen.md) · [Frozen original](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md)

**A change AJ spotted during review.** The original assessment cited `localGit` and mentioned shared Git setup in its file list. It missed why a reviewer would follow the callers. The helper now chooses the default runner and sets how Git runs for both repository inspection and source lookup. AJ would look for tests covering the different ways those callers use it. One example in the code is the ignore check, which passes two accepted exit codes. [Original citation](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#source-resolution-verifies-a-literal-committed-regular-file-blob) · [The shared helper](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/git.mjs#L3-L11)

- Repository inspection calls the helper from `inspectConfigurationOwnership`, `inspectConfigurationIgnore` and `inspectGit`. [Configuration ownership](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/git.mjs#L15-L17) · [Ignore check and its accepted exit codes](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/git.mjs#L59-L61) · [Repository and worktree lookup](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/git.mjs#L97-L104)
- Source lookup calls it from `readSourceHead` and `readSourceReferences`. [Both source callers](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L20-L28)

<details>
<summary>Next trial, once AJ confirms the PR is new to him</summary>

The proposed fresh case is `sindresorhus/cli-truncate` PR #19. Its four changed files fit the 24-path limit. Even the complete before and after files together fit the 64 KiB excerpt budget, and each fits the 32 KiB per-file limit. It has a separate issue describing the original request. [Original request](https://github.com/sindresorhus/cli-truncate/issues/18) · [Pinned four-file comparison](https://github.com/sindresorhus/cli-truncate/compare/42f602d1af13387515c8d6b7f02915c7021c0544...763bda98793c56c78fc00f80bfe1754b78e65c7d)

Once AJ confirms, use Wayline to generate the opening from the pinned goal, changes and recorded checks in a fresh assessment with his notes withheld. Preserve the first generated screen, including which changes Wayline picked, before showing it to AJ. Record separately whether the screen and its links were easy to use and whether Wayline picked a change worth inspecting.

3FC #111 has 36 changed paths. The current exporter also binds its inputs to Wayline PR #15. Running it on the fresh case would require changing that binding and supplying the new pinned inputs. [3FC comparison](https://github.com/ajfisher/3fc/compare/1b1257bba6d841d541e2ec0d062b3ceb819b269b...9d8619638aeac9e22a1b08daf93d72ba082f0078) · [Size limits](https://github.com/ajfisher/wayline/blob/cf47e174a8de6fcb265f6cc07051924870b7259c/src/evaluation/assessment-context.mjs#L9-L12) · [Case binding](https://github.com/ajfisher/wayline/blob/cf47e174a8de6fcb265f6cc07051924870b7259c/src/evaluation/assessment-context.mjs#L59-L77)

</details>

## Replay offline

From the Wayline checkout with Node 24 and the two historical commits available locally:

```sh
sample=docs/evaluation/wayline-14/pr-15
node scripts/assess-changes.mjs report . "$sample/candidate.json"
node scripts/assess-changes.mjs context . > /tmp/wayline-pr15-context.json
```

Both commands read committed Git objects and write to stdout. An exit of 0 means the requested output was produced. An exit of 2 reports invalid input or an unavailable comparison. The checkout may be on a later commit. The script verifies the bundled #26 manifest digest, frozen issue body, observation head and changed paths. The candidate binds the case, selected head and SHA-256 of the packet’s compact UTF-8 JSON before the digest field is added.

The packet contains the observed issue revision, both endpoint identities, literal before/after source and the two historical GitHub observations. For each of up to 24 changed paths it reads regular UTF-8 blobs up to 32 KiB. It trims shared outer lines beyond three lines of context, retaining exact line endings and the entire intervening span. Additions and deletions identify the absent side. A 64 KiB total excerpt budget applies in Git path order, before then after. The packet records each cropped range or omitted whole side and its reason. Unchanged dependencies and runtime behaviour are outside this comparison.

Candidate input is bounded to 32 KiB, eight changes and four locators per change. Each locator must fit an exported range on the cited side. The report keeps declared gaps, missing path declarations, routine and unclassified work visible. The structured candidate adds a title, intent relation and lines, uncertainty and an optional human question to #26’s change record. Feed the original bytes directly to the independent evaluator after freezing the human reference. [Evaluation and adjudication](../../README.md#run-and-read-the-comparison)

## Run a separate blind assessment

Use the existing authorised Codex login. From the Wayline root, prepare a fresh directory and send only the neutral prompt followed by the packet to one ephemeral session. The filesystem profile denies reads at the root. The session runs outside the repository with project instructions, shell, connectors, web search, memory and delegation disabled.

```sh
sample=docs/evaluation/wayline-14/pr-15
run_dir=$(mktemp -d)
mkdir "$run_dir/empty"
node scripts/assess-changes.mjs context . > "$run_dir/context.json"
cat "$sample/assessor-prompt.txt" > "$run_dir/input.txt"
printf '\n' >> "$run_dir/input.txt"
cat "$run_dir/context.json" >> "$run_dir/input.txt"
/usr/bin/time -p codex -a never exec -C "$run_dir/empty" \
  --ignore-user-config --ignore-rules --ephemeral --skip-git-repo-check --strict-config --json \
  -m gpt-6.1-terra -c 'model_reasoning_effort="medium"' -c 'forced_login_method="chatgpt"' \
  -c 'default_permissions="packet"' -c 'permissions.packet.filesystem={":root"="deny"}' \
  -c 'permissions.packet.network.enabled=false' -c 'web_search="disabled"' \
  -c 'project_doc_max_bytes=0' -c 'skills.include_instructions=false' \
  --disable shell_tool --disable unified_exec --disable apps --disable plugins --disable multi_agent \
  --disable in_app_browser --disable memories --disable hooks --disable request_permissions_tool \
  -o "$run_dir/candidate.json" - < "$run_dir/input.txt" > "$run_dir/events.jsonl" 2> "$run_dir/session.log"
```

Check the exit status, inspect event types for tool actions and record the final usage and wall time. On a failed or tool-using run, keep the failure record and stop before using its output. For a completed blind run, freeze the candidate bytes, then run `node scripts/assess-changes.mjs report . "$run_dir/candidate.json"`. The script reports a stale head, changed packet or invalid citation as an input error. Keep the original output available for independent adjudication.

## Recorded experiment

On 19 November 2026 UTC, Codex CLI 0.159.3 used the existing ChatGPT login. Two CLI invocations produced one assessment. The service rejected the desktop model name `gpt-6.2-astra` before generation (2.59 s). The authenticated CLI catalogue identified `gpt-6.1-terra` as available. It completed one turn in 51.39 s at medium reasoning effort. The only completed item was the final agent message. Codex reported 30,018 input tokens, zero cached input tokens and 2,662 output tokens, including 43 reasoning tokens. A monetary charge was unavailable.

| Frozen input or output | SHA-256 |
| --- | --- |
| #26 case bytes | `74c21ace7b8869cf3a802f44290b74068820f82de19f104d7002db29b1804bf2` |
| Context identity | `e2d1a69a16d06fd661c0207153340f16b7bc05a5afdc52faafb19c4c39eb7990` |
| Prompt plus printed packet, 72,720 bytes | `8c741cacbdaf780e07c3272344179675af28af21e8423dd50c0dbb4292d80406` |
| Unedited candidate bytes | `40df345ebe04fa6296999aa09dfe2548637d4d804010daa16893e57c9c12862f` |

The 11 changed paths supplied 59,498 bytes of source. The two observation summaries are a bounded historical record. GitHub associated the workflow run and managed review summary with the frozen head. Range resolution, CI execution and the review disposition each leave behavioural correspondence open. [Recorded observations](observations.json) · [Frozen case](../case.json)
