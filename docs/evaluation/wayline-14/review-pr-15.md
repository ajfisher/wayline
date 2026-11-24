# Your review of PR #15

What changed in PR #15 that a reviewer should care about, given what issue #14 asked for? Write down your answer first. Later we’ll compare it with Wayline’s answer to see what it caught, missed or got wrong. You need two browser tabs and a private note. Codex handles the JSON.

If you see Wayline’s individual findings at any point before approving your list, mention it at handoff or approval. We can still use that feedback as an informed review and leave the blind score open.

## First pass · up to 30 minutes

1. Open these two tabs. Read the short goal, then review the changes as you normally would. PR #37 contains Wayline’s answer, including in its **Files changed** tab. Save that for the second pass. [Frozen issue #14 goal](https://github.com/ajfisher/wayline/blob/8d4943c52161b7c692d65cab1743ea4f8fce4a10/docs/evaluation/wayline-14/intent.md?plain=1) · [Exact PR #15 diff](https://github.com/ajfisher/wayline/compare/4af06ef0f5cd0ad707f16a061721447f35f1a426...1071eb381dda24fd70860df5861bd33d0d8c4c82)
2. Open a private note outside the repo. For each change worth mentioning to a teammate, jot down or dictate **what changed, why it matters for the goal, and where you saw it**. A file and function, a line in the diff, or a code link is enough to locate it. Say “before” for removed code. Use your own words and as many or as few bullets as you need.
3. Stop when you’re done or the time is up. Group routine edits in one line if useful. Name anything you skipped or couldn’t judge and why. If you found nothing consequential, say how much you reviewed.

You can copy these headings into your notes app or a text file.

```text
PR #15 — my review

Changes that mattered
- …

Routine, unclear or unread
- …
```

For example, a note about a **fictional booking app** might read “Cancelling after check-in now needs a supervisor. That covers the goal about late cancellations. I saw it in bookings.js, cancelBooking. I couldn’t tell how a receptionist corrects a mistake.” That is enough detail to work with.

## When your notes are ready

Save a dated copy. In your Wayline Codex chat, say **“My PR #15 notes are ready”** and paste the bullets, attach the note or give its private file path. That chat coordinates the evaluation. The isolated session that produced Wayline’s answer has finished. Keep the note off GitHub and out of any future assessor run.

Codex will put your notes into the evaluator’s format, look up the exact code and goal lines, and show you a **plain-language list** to check. You supply the findings. Codex will ask about ambiguous notes and leave unanswered questions open. Correct the list or say **“I approve this as my PR #15 reference.”** Codex then saves the approved version and its checksum privately before showing you Wayline’s report.

## Second pass · after you approve your list

Read Wayline’s report alongside your saved list. In ordinary words, say which statements match your notes, what Wayline missed, and which statements are wrong, routine or uncertain. If you confirm a real change your list missed, flag it as a new finding. When you follow a source link, say whether those lines support the statement, contradict it or concern something else. It’s fine to leave a link unjudged. Codex records these judgements in a separate file and runs the comparison.
