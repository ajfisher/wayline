PR #15 lets you check whether cited lines exist in a commit on your machine. Two things affect how you read the result. An edit can be visible in your editor before you commit it, and someone can push to the PR while your checkout is offline.

*behaviour* · **`missing` in the commit.** You’ve added line 80 to a 79-line file in your editor. `readSourceReferences` still counts 79 committed lines, so it marks a citation to line 80 `missing`. [See when a cited line is marked `missing`](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L91-L95)

*behaviour* · **`current` on your machine.** Even after a teammate pushes, `subjectFreshness` can still return `current` if the citation resolves at your local `HEAD` and Wayline reads that same commit again at the end of the check. [See when Wayline returns `current`](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L4-L11)

<details>
<summary>Changes from all 11 files were included.</summary>

In six files, the excerpts leave out some unchanged lines around the edits.

</details>

[CI run ✓ Passed](https://github.com/ajfisher/wayline/actions/runs/43001987312/attempts/1) · [Codex review ✓ No findings](https://github.com/ajfisher/wayline/pull/15#issuecomment-6793130847).<br>
GitHub recorded a passing run for this PR commit. The record doesn’t show exactly which version of the files the tests ran against.

<details>
<summary>Other findings</summary>

- *contract* · You can check up to eight line ranges at once and pin them to one local commit with `--commit`. [Source options and limits](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/docs/implementation/m1c.md?plain=1#L12)
- *contract* · Finding the cited lines in Git leaves open whether the code ran or does what the citation claims. [What the report says about a source match](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L38-L41)
- *routine* · A test replaces a three-line file with one uncommitted line and checks that lines 2–3 still resolve in the commit. [The edit and the assertion](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/tests/source-evidence.test.mjs#L15-L32)
- *authority* · This milestone allows Wayline to read source and CI results while you keep control of changes and merges. [M1c operating instructions](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/AGENTS.md?plain=1#L29)
- *unclassified* · Checking GitHub’s latest PR commit, collecting its CI results and demonstrating both on PR #12 still need evidence beyond a local line lookup. [What issue #14 asks Wayline to demonstrate](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1#L4-L6)

</details>

**After one skim, where would you look first and why? After one click, did those lines help make a judgement?**

[Original assessment](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md)
