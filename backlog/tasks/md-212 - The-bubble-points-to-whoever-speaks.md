---
id: MD-212
title: The bubble points to whoever speaks
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 212000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Bubble needs to point to the speaker."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause: a captive freed outside a fight leaves the map in the same moment, so the thanks and the clue hung over an empty square; and the tail was a few pixels long and lost its place when the bubble was moved to stay on the screen.
Now the speaker's square has a ring, the tail runs from the words into that square wherever the bubble had to go, the words never cover the square, and the speaker's name stands above them. Somebody who has left the map is drawn there (a blue disc with their initial) until they have spoken. A speaker outside the visible part of the map is brought into sight, unless the person has moved the map by hand in this fight.
Test: `tests/table-moments.spec.mjs`.
<!-- SECTION:NOTES:END -->
