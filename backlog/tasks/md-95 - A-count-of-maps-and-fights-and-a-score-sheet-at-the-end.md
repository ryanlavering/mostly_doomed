---
id: MD-95
title: 'A count of maps and fights, and a score sheet at the end'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "I'd like the main screen to list somewhere how many maps/encounters have been completed, and when the game wraps up (everyone dies) I want a score sheet wrap-up that gives overall metrics as well as a brief, comedic overview of the party's adventure."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
g.tally (src/table/tally.js) adds it up as it happens, for the log keeps only 60 events; it goes back with a rewind. The words are src/table/epitaph.js, the same on every device. A small count on the map opens the sheet at any time.

Tested: tests/table-tally.spec.mjs
<!-- SECTION:NOTES:END -->
