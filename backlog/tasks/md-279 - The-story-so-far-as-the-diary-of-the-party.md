---
id: MD-279
title: 'The story so far as the diary of the party'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 279000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: a light theme, like a scroll that tells the tale of the party. The main view is prose: the diary of the journey, its highlights as context for the story points. Light colour or font effects for people, monsters and places. Each encounter opens for the details of the fight.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The owner picked look A2 with "we" as the voice. `src/table/diary.js` makes the record into sentences, `src/table/scroll.js` draws them, `src/table/storyline.js` shows the scroll first and the log behind a button. Tried on a game of 300 rooms (12,000 rows: about 250 blocks). Tests: `tests/diary.spec.mjs`. Design: `docs/design/chronicle.md`.
<!-- SECTION:NOTES:END -->
