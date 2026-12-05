You can now use Wayline offline to check whether the lines someone cited exist in the Git commit you’re reviewing.

*behaviour* · **Wayline can say `current` after someone pushes to the PR.** `subjectFreshness` compares the cited commit with your local `HEAD`. If a teammate pushes while you’re offline, the older commit on your machine can still match. [See which two commits Wayline compares](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/evidence.mjs#L4-L27)

*behaviour* · **A line you can see in your editor can still be `missing`.** Say your edit adds line 80 to a 79-line file. `readSourceReferences` counts the lines in the committed file, so a citation to line 80 comes back `missing` until that line is in the commit you select. [See where Wayline reads the file and checks the last cited line](https://github.com/ajfisher/wayline/blob/1071eb381dda24fd70860df5861bd33d0d8c4c82/src/source-evidence.mjs#L75-L96)

<details>
<summary>Coverage · Changes from all 11 files were included. Whether the cited code does what someone claims still needs review.</summary>

Six files had unchanged lines trimmed. GitHub recorded a successful workflow run for this head and Codex reported no findings. The exact tree CI tested is unknown. [Original evidence and file-by-file coverage](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#evidence-and-coverage)

The frozen report has five other findings.

- *contract* · [How to request a source check](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#inspector-accepts-explicit-source-ranges-and-an-optional-commit) and [what the result tells you](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#opt-in-reports-separate-source-evidence-dimensions)
- *routine* · [Which cases the tests exercise](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#synthetic-tests-exercise-source-identity-and-report-boundaries)
- *authority* · [What the milestone permits](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#operating-instructions-move-the-current-task-to-m1c)
- *unclassified* · [Which PR, CI and demonstration checks the diff leaves open](https://github.com/ajfisher/wayline/blob/69491d4c230299050436be9169eab6ddeccb4e33/docs/evaluation/wayline-14/pr-15/report.md#the-supplied-changes-show-source-observations-but-no-pr-or-ci-selection)

</details>

**After one skim, where would you look first and why? After one click, did those lines help make a judgement?**
