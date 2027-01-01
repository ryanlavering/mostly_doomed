---
id: MD-263
title: 'The story so far: one account to zoom into with maps and the path through the world'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 263000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: redesign the story view of the menu: a single linear account of play and story, with filters and layers of detail, maps as they were at the time, linked both ways, and an isometric view of the world with the path of the party; tied in with record, replay and snapshots.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Design: docs/design/chronicle.md. First step: a lasting record on each device (only the last 60 events are kept today).
Steps 1 and 2 built (2026-12-31): the record (src/table/chronicle.js), the timeline behind the book button (account.js, storyline.js), the running log reads the record. Tests: tests/chronicle.spec.mjs. Step 3 built: the world from above behind the compass with the party's way through it, the flat map as the alternative (src/map/isoworld.js; tests/table-worldmap.spec.mjs). Next: 4 the map of the moment beside the timeline, 5 play and export.
Step 4: the map beside the account (src/table/moment.js, momentpane.js), linked both ways, and the world with the way so far. Tests: tests/moment.spec.mjs, tests/table-worldmap.spec.mjs. In two real games of 48 s, 3,068 of 3,070 tokens stood where they had stood. Step 5: playing it, story files, saved games carry it, long test games save it. Left: a home for the story maps list.
<!-- SECTION:NOTES:END -->

Last piece, 2026-12-31: the Journal page is gone. Clues and facts are in the story so far (its last line says what is still open); the two DM lists are Stories to come. Tests: stories, story-maps, stories-own.
