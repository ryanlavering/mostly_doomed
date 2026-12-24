---
id: MD-26
title: 'Rewards: treasure for a room, and help choosing how much'
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-24T23:08:00Z'
labels:
  - dm
dependencies: []
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-330.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-24: src/map/treasure.js, a budget of our own: 40 gp for a level 1 party at Hard, times level^1.4 and the danger; better potions, blades, shields and scrolls by level. The scene's prize, small prizes in room features, and 'Suggest a prize' in the map editor use it. Fixed on the way: a potion of greater healing healed nothing. Tests: tests/table-loot.spec.mjs.
<!-- SECTION:NOTES:END -->
