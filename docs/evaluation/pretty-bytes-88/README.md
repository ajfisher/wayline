# Fresh reading trial · pretty-bytes PR #88

[Open the generated screen](opening-screen.md)

This two-file PR has a separate public issue and fits the exporter’s 24-path limit. We selected it before the assessment. The trial asks whether a reader can explain the intended behaviour, choose where to inspect first and say why, after one skim. AJ’s first reading and prior familiarity are unconfirmed. [Pinned comparison](https://github.com/sindresorhus/pretty-bytes/compare/4186190a6d66fead27427b0c6d92b5a5b044b990...a8b20843edce4edf70b69e2763f32121450a18ff) · [Previous trial and AJ’s feedback](../cli-truncate-19/README.md#ajs-reading-of-the-first-screen)

## What the assessor saw

Wayline exported the observed issue, both commits, changed sections from both files (12,741 source bytes) and two summaries of GitHub records. Both files had some unchanged lines trimmed. The fork prevented Wayline’s live inspector from collecting its own checks and reviews. Separate GitHub queries returned zero check runs or workflow runs for the head and zero formal reviews for the PR. Whether the upstream tests ran is unknown. [Case manifest](case.json)

The [frozen issue text](intent.md) preserves the upstream line numbers. We normalised line endings, removed trailing horizontal whitespace and added a final newline. The manifest records the hashes of the observed and normalised bytes. GitHub reported no visible edits. Its original issue revision remains unverified. [Upstream issue](https://github.com/sindresorhus/pretty-bytes/issues/82)

The assessor received the [neutral assessment prompt](../wayline-14/pr-15/assessor-prompt.txt), the [presentation prompt](https://github.com/ajfisher/wayline/blob/8b66ddb4de6c64e10bbadabee4763d5b025c01c4/docs/evaluation/pretty-bytes-88/opening-prompt.txt) and Wayline’s printed packet, joined with one additional LF between each. AJ’s notes, other screens and upstream review arguments were withheld. In one tool-free turn the assessor chose the example, the inspection order and the line range behind every label.

## What happened on the first run

The [original formatter](https://github.com/ajfisher/wayline/blob/a505a78c9e08ba9bc7387bc92d7a05c106a5a659/src/evaluation/assessment-report.mjs) rejected the response. It expected a string in `introduction` and a citation in `context`. The assessor grouped its text and citation in `introduction` and used `context` for its reason to inspect. We froze the [raw reply](https://github.com/ajfisher/wayline/blob/b2cd46b6cbfac9fd89fdea75b956b272420da3ef/docs/evaluation/pretty-bytes-88/candidate.json) before teaching the renderer to read that layout. The screen reproduces the original wording, link selections and order. There was one model call.

The example link highlights the relevant table row. Its column headings sit one line above the highlight. The two lead links land on the selected implementation decision and test assertions. Whether those lines help a new reader make a judgement remains for the skim.

## Replay

With Node 24, set `subject` to a local pretty-bytes checkout containing the two commits in the manifest. Rendering the saved candidate is offline.

```sh
sample=docs/evaluation/pretty-bytes-88
node scripts/assess-changes.mjs --case pretty-bytes-88 context "$subject"
node scripts/assess-changes.mjs --case pretty-bytes-88 opening "$subject" "$sample/candidate.json"
```

Codex CLI 0.159.3 used the existing ChatGPT login, `gpt-6.1-terra` and medium reasoning in an isolated session. The recorded events were one thread start, one turn start, one agent message and one completed turn. The process exited successfully in 48.11 seconds. Usage was 18,500 input tokens (8,064 cached) and 2,423 output tokens (763 reasoning). Monetary cost was unavailable. [Session isolation settings](../wayline-14/pr-15/README.md#run-a-separate-blind-assessment)

| Frozen item | SHA-256 |
| --- | --- |
| Case manifest | `b872d56c0be0d7486ae37369b265b717ab7538076e096a4ce2d8329e8c38db96` |
| Context identity | `ba4c7428db3cd72e288698f38e2c6b1a7b5529b016102664950bc6b19cd5cd53` |
| Printed packet | `a29249bf672f6721164b5d2659631b2bc1528eb5ac9096f48fa3c34595d16089` |
| Model input (20,928 bytes) | `20168953b2a5345bbcbcc05063bcdb31068963662723ae6b088091b30e0bf36d` |
| First candidate | `d65ebca2db19168d54b5f56219bd6430502c0224a489368a7647c31bdaad6fb3` |
| Rendered screen | `b94285a3ca601f48747a7d708ba36af5a21b49674277cad1f142a84ae6737e3a` |
