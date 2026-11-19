# Assessing PR #15 against issue #14

For the independent evaluation, freeze your private reference and its SHA-256 **before opening the candidate or report**. The report contains the assessor’s findings. The reference instructions can be followed independently. [Blind reference procedure](../../README.md#ajs-independent-pass)

The example has seven advisory candidates and two human questions. Open the report to inspect each proposed consequence, its relationship to the frozen goal and the exact lines the assessor saw. Path coverage and context limits follow the candidates. [Human report](report.md) · [Original candidate JSON](candidate.json)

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

The 11 changed paths supplied 59,498 bytes of source. The two observation summaries are a bounded historical record. GitHub associated the workflow run and managed review summary with the frozen head. Range resolution, CI execution and the review disposition each leave behavioural correspondence open. Independent accuracy and human effort await AJ’s reference and adjudication. [Recorded observations](observations.json) · [Frozen case](../case.json)
