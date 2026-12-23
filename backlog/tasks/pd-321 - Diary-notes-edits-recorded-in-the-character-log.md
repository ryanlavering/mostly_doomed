---
id: PD-321
title: 'Diary: notes edits recorded in the character log'
status: Review Complete
assignee: []
created_date: '2026-12-16T22:42:00Z'
updated_date: '2026-12-18T01:50:00Z'
labels:
  - v5.0
dependencies: []
ordinal: 606000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-16 (JC-37 item 6): Notes is the durable freeform log; it folds under More and stays collapsed above the log list until needed. Adding a note logs the first snippet of the diff, e.g. Diary: "Afterward, we slept..."; deletions are rendered strikethrough.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-18 on v5.0-dev. Notes and the old Character log tabs are now one tab, Notes & log: a collapsed Notes box (alignment, backstory, notes) sits above the log list and opens only when wanted (the old notes sub-tab alias opens it). Editing the notes text adds a log line of the first 40 characters of what went in, e.g. Diary: "Afterward, we slept in the barn and the…"; what was cut shows struck through; an unchanged save adds nothing. The log list repaints in place so a click is not lost on blur. diaryDiff() in characters.js. Tests: tests/characters-notes-log.spec.mjs. Not done: backstory edits are not diaried (notes only, per the owner).
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): characters-notes-log.
