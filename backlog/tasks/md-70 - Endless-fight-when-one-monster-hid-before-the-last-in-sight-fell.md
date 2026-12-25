---
id: MD-70
title: 'Endless fight when one monster hid before the last in sight fell'
status: Done
assignee: []
created_date: '2026-12-25T14:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Full auto playtest, seed 52: a giant bat was out of sight, the orc fell, and the fight went on to round 322. The count of rounds without an enemy in sight began only when the last one in sight slipped away, not when it was killed.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
passTurn in src/table/encounter.js starts the count whenever nobody is in sight. Test: tests/table-lurk.spec.mjs "MD-70".
<!-- SECTION:NOTES:END -->
