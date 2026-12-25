---
id: MD-75
title: 'A big monster shut in where it cannot come out'
status: Done
assignee: []
created_date: '2026-12-25T17:20:00Z'
labels:
  - playtest
dependencies: []
ordinal: 75000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Full auto playtest, seed 61: a winter wolf (two squares a side) stood behind gaps one square wide and "found nothing to do" while the party shot it. On rolled maps 16 percent of such monsters were placed like that.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A big monster is placed where it can walk to the party at its own size, if the map has such a place (`roams` in src/map/scene.js); the share fell to 7 percent, on maps with none. One that guards something stays within seven squares of it, shut in or not. Squeezing through a smaller gap (SRD) is not built. Test: tests/table-populate.spec.mjs "MD-75".
<!-- SECTION:NOTES:END -->
