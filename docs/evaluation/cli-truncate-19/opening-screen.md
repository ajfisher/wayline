Someone wants to shorten terminal text using a different marker or no marker. The marker's width and the chosen truncation options can affect what fits in the available space.

*behaviour* · **One-column output returns the chosen marker** An empty marker returns no text at one column, while a marker wider than one column may exceed the requested width; this happens before checking whether the input already fits. [Return the chosen marker when only one column is available](<https://github.com/sindresorhus/cli-truncate/blob/763bda98793c56c78fc00f80bfe1754b78e65c7d/index.js#L45-L52>)

*behaviour* · **End word-boundary selection reserves one column** With preferred word boundaries, an empty or wider marker uses the same boundary search as the ellipsis, potentially leaving space unused or producing output wider than requested. [Choose the end word boundary using a fixed one-column allowance](<https://github.com/sindresorhus/cli-truncate/blob/763bda98793c56c78fc00f80bfe1754b78e65c7d/index.js#L88-L91>)

<details>
<summary>Changed sections included for all 4 files.</summary>

Unchanged lines around edits were trimmed in 4 files.

</details>

GitHub returned no check runs for this commit. Whether tests ran is unknown. [ci record](<https://api.github.com/repos/sindresorhus/cli-truncate/commits/763bda98793c56c78fc00f80bfe1754b78e65c7d/check-runs>)

GitHub returned ten formal reviews, all on earlier commits. [review record](<https://api.github.com/repos/sindresorhus/cli-truncate/pulls/19/reviews?per_page=100>)

<details>
<summary>Other findings</summary>

- *behaviour* · Callers can choose another string or an empty string, while callers who omit the option retain the ellipsis default. [Default marker can be replaced through an option](<https://github.com/sindresorhus/cli-truncate/blob/763bda98793c56c78fc00f80bfe1754b78e65c7d/index.js#L23-L31>)
- *behaviour* · A marker wider than the remaining half can make the result exceed the requested width, because the first slice is retained before the marker width is deducted from the second slice. [Middle truncation keeps half the columns before the marker](<https://github.com/sindresorhus/cli-truncate/blob/763bda98793c56c78fc00f80bfe1754b78e65c7d/index.js#L69-L82>)
- *routine* · The added assertions illustrate replacement across positions and some spacing, wide-text and ANSI cases, but do not demonstrate the empty-marker example or multi-column marker behavior. [Tests add examples using a period as the marker](<https://github.com/sindresorhus/cli-truncate/blob/763bda98793c56c78fc00f80bfe1754b78e65c7d/test.js#L47-L56>)

</details>

**After one skim and one click, did the screen take you to the lines you needed? Was a change Wayline picked worth inspecting, and why?**

[Original assessment](candidate.json)
