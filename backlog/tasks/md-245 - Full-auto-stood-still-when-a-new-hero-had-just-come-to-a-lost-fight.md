---
id: MD-245
title: 'Full auto stood still when a new hero had just come to a lost fight'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 245000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the long games for 1.0 (seed 102): the last hero in the turn order fell while somebody new stood on the map and was to join from the next round. The fight counted as lost, the defeat panel saw somebody standing, and nobody went on.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/encounter.js: a fight is lost only when no hero on the map is up, in the order or not; one who comes to a lost fight takes it up again. Test: tests/table-over.spec.mjs.
<!-- SECTION:NOTES:END -->
