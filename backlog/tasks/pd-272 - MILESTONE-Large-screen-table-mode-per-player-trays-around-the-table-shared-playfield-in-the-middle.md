---
id: PD-272
title: >-
  MILESTONE: Large-screen table mode - per-player trays around the table, shared
  playfield in the middle
status: To Do
assignee: []
created_date: '2026-12-12T22:32:00Z'
labels:
  - epic
  - milestone
  - v5.0
  - game-table
  - large-screen
  - v5.x
milestone: m-3
dependencies:
  - PD-263
ordinal: 475000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-12. A large-screen view of the game table: the mat shows a rolling tray for each player, spaced around the table, and a common playfield in the middle for player models, enemy models, a movement grid, terrain and so on, added over time. Two layouts: Sparse (player trays separate from each other and from the common area) and Dense (one common area; each player rolls from their side and rolls may spill over the common area under physics; anything knocked over is picked up, righted and set back down, like bumped dice on a reroll). Design: docs/design/game-table-integration.md, section Large-screen mode. Cards: PD-273 replayable rolls, PD-275 Sparse layout, PD-276 Dense shared area + knocked-over reset, PD-274 playfield scaffold.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Large-screen view shows one tray per player around a table, Sparse and Dense selectable
- [ ] #2 A roll made on any device is shown on the large screen and matches the recorded result
- [ ] #3 In Dense mode knocked-over objects return upright to their places after the roll
<!-- AC:END -->
