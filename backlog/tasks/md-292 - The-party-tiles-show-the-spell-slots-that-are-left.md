---
id: MD-292
title: 'The party tiles show the spell slots that are left'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 292000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: the mini cards should include some info on spell slots, if it fits.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A blue strip under the health bar: a group for each spell level, a piece for each slot, spent ones dark. The health bar is 2 px slimmer, so a tile is as tall as before. Nobody in the party casts: no strip, as before. The words (pointer at rest, and for screen readers) give the numbers. The public card carries slots [[level, left, of]]. Also: the level was cut off on a narrow tile beside three-digit hit points; there only the current number shows. Tests: tests/table-slotstrip.spec.mjs.
<!-- SECTION:NOTES:END -->
