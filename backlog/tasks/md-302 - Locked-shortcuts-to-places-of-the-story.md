---
id: MD-302
title: 'Locked shortcuts to places of the story'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 302000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-02: locked doors, perhaps secret ones, as shortcut paths straight to story destinations: to the nearest unreached one, with a radius by the level of the lock.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/map/passage.js: now and then a new map under a roof has a small room behind a locked door with a passage in it, to the nearest place of a story or a quest they have heard of. The lock has the lowest level that reaches it (2, 4 or 8 places for levels 3, 4, 5), and is never harder than the party may meet. One in four is hidden, with a hint. It works both ways; where it leads is told once they have gone it. House rule passage. Tests: table-passage.spec.mjs.
<!-- SECTION:NOTES:END -->
