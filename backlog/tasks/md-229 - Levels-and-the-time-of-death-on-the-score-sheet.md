---
id: MD-229
title: 'Levels and the time of death on the score sheet'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 229000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "In score sheet, list character levels and (if dead) the time of death (in game time)."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Every hero has a line now, also one who has done nothing yet, with their level. The dead have the level they died at and a line like "Died day 2, 9:40 pm". Heroes who died before this change have no time.
Tests: `tests/table-tally.spec.mjs`.
<!-- SECTION:NOTES:END -->
