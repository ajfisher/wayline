# Fresh opening screen trial · cli-truncate PR #19

[Open the generated screen](opening-screen.md)

AJ confirmed on 6 December 2026 that he had never reviewed this PR and was unfamiliar with the codebase. We picked it because it has a separate issue explaining the user’s goal and four changed files that fit the exporter. The trial asks two separate things. Can a new reader use the screen and its links? Did Wayline independently pick anything worth inspecting? AJ’s judgement is pending. [Original issue](https://github.com/sindresorhus/cli-truncate/issues/18) · [Pinned comparison](https://github.com/sindresorhus/cli-truncate/compare/42f602d1af13387515c8d6b7f02915c7021c0544...763bda98793c56c78fc00f80bfe1754b78e65c7d)

## What the assessor saw

Wayline exported the observed issue body, the two commits, 6,901 bytes of changed source and surrounding context across all four files, and two summaries of GitHub records. All four files had some unchanged lines trimmed. GitHub exposed no visible edits to the issue body. The manifest preserves the observed bytes and checksum. Its original historical revision remains unverified. [Frozen inputs and record identifiers](case.json)

Wayline’s live inspector reported that it could not collect checks or reviews for this fork PR. Separate read-only GitHub queries returned zero check runs or workflow runs for the pinned head and ten formal reviews on earlier commits. Only these observations and their links went into the packet. AJ’s notes, the PR #15 examples and other reviewers’ arguments were withheld. [Wayline fork handling](https://github.com/ajfisher/wayline/blob/c026835f6dc98c4f9af746abf10a25f2117e83ed/src/ci-evidence.mjs#L23-L34)

The reader format, neutral prompt and renderer were fixed before the run. In one tool-free turn the assessor chose two leads from five findings and supplied each lead’s link label and first citation. Wayline checked the locators against the exported excerpts and rendered the selections in the order supplied. The first generated screen and candidate are preserved byte for byte. No one rewrote or ranked them after generation. [Frozen presentation prompt](https://github.com/ajfisher/wayline/blob/c026835f6dc98c4f9af746abf10a25f2117e83ed/docs/evaluation/cli-truncate-19/opening-prompt.txt) · [Candidate](candidate.json)

## Replay

From Wayline with Node 24, set `subject` to a local cli-truncate checkout containing both commits in the pinned comparison. These commands need no network or model call.

```sh
sample=docs/evaluation/cli-truncate-19
node scripts/assess-changes.mjs --case cli-truncate-19 context "$subject"
node scripts/assess-changes.mjs --case cli-truncate-19 opening "$subject" "$sample/candidate.json"
```

The model input was the existing neutral [assessor prompt](../wayline-14/pr-15/assessor-prompt.txt), the [presentation prompt](opening-prompt.txt) and Wayline’s printed packet, joined with one additional LF between each. Codex CLI 0.159.3 used the existing ChatGPT login, `gpt-6.1-terra`, medium reasoning and the [isolated session settings](../wayline-14/pr-15/README.md#run-a-separate-blind-assessment). The recorded events were one thread start, one turn start, one agent message and one turn completion. The process exited successfully in 35.97 seconds. Usage was 15,540 input tokens, zero cached input tokens and 1,736 output tokens, including 73 reasoning tokens. Monetary cost was unavailable.

| Frozen item | SHA-256 |
| --- | --- |
| Case manifest | `3277a64666c4a249493b8a8fd9a2bbb9379e119c0243dec9e16f1d8fadeb8795` |
| Context identity | `6bba084edeb43395e02f96ce0b40685fba9bdf21a668ea002f964fc38ae604e5` |
| Printed packet | `81fadedf6baaba3bc4b1df12370ddc7c1761f95c6ecabe8961656c5fd0f18d32` |
| Model input (15,799 bytes) | `af55898dede74e0f91f235714929e9486ffeeede919fad4f529a3b22001fb3fa` |
| First candidate | `dc92760d892d93751bb9fb27187e22fbc617ba9e7aa2e4f012ad530d14c04914` |
| Rendered opening screen | `60126faa904543af600c779dac922107ccb36042cefba17f256e817f8f60fbf9` |
