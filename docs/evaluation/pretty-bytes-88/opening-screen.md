A user formatting 1001 bytes with the binary option expects 1001 B. The request reports that it instead produced 1000 B. [Requested binary output for 1001](<https://github.com/ajfisher/wayline/blob/8b66ddb4de6c64e10bbadabee4763d5b025c01c4/docs/evaluation/pretty-bytes-88/intent.md?plain=1#L4-L5>)

Inspect the precision calculation first: it determines whether four-digit binary values retain their digits and also applies beyond the reported range. Tests and review records do not establish whether the change passed or was accepted.

*behaviour* · **Choose precision from the scaled integer length** Four-digit scaled values can retain four significant digits; larger scaled values can also display more digits than before. [How is precision chosen after scaling?](<https://github.com/sindresorhus/pretty-bytes/blob/a8b20843edce4edf70b69e2763f32121450a18ff/index.js#L141-L144>)

*contract* · **Update binary tests to expect 1001 B** The tests now specify the requested result for both number and bigint inputs at 1001. [What output is asserted for 1001?](<https://github.com/sindresorhus/pretty-bytes/blob/a8b20843edce4edf70b69e2763f32121450a18ff/test.js#L159-L160>)

<details>
<summary>Changed sections included for all 2 files.</summary>

Unchanged lines around edits were trimmed in 2 files.

</details>

GitHub returned no check runs for this commit. Whether tests ran is unknown. [ci record](<https://api.github.com/repos/sindresorhus/pretty-bytes/commits/a8b20843edce4edf70b69e2763f32121450a18ff/check-runs>)

GitHub returned no formal reviews for this PR. [review record](<https://api.github.com/repos/sindresorhus/pretty-bytes/pulls/88/reviews?per_page=100>)

<details>
<summary>Other findings</summary>

- *contract* · The tests specify 827181 YiB for a large input where they previously specified 827000 YiB; corresponding binary bit assertions are added. [What large binary output is now asserted?](<https://github.com/sindresorhus/pretty-bytes/blob/a8b20843edce4edf70b69e2763f32121450a18ff/test.js#L163-L164>)
- *routine* · Reviewers have examples of the broader precision rule for decimal units, bits and locale formatting. [What large decimal output is tested?](<https://github.com/sindresorhus/pretty-bytes/blob/a8b20843edce4edf70b69e2763f32121450a18ff/test.js#L50-L50>)

</details>

**After one skim, what does someone expect to happen, where would you look first, and why?**

[Original assessment](candidate.json)
