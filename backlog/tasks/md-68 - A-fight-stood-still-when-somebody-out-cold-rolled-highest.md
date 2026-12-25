---
id: MD-68
title: 'A fight stood still when somebody out cold rolled highest'
status: Done
assignee: []
created_date: '2026-12-25T15:30:00Z'
updated_date: '2026-12-25T15:45:00Z'
labels:
  - bug
dependencies: []
ordinal: 68000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest (seed 42): a new fight began while one of the party still lay unconscious from the last one. They had the best initiative, so the first turn was theirs, and nobody ended it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The first turn goes to the first who has one (a dying character's is their death save), and whoever lies there counts as down in the new fight too. tests/table-dying.spec.mjs: 'a fight begins with somebody who has a turn…'.
<!-- SECTION:NOTES:END -->
