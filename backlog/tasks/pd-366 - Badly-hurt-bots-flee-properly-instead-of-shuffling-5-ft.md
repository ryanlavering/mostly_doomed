---
id: PD-366
title: Badly hurt bots flee properly instead of shuffling 5 ft
status: To Do
assignee: []
created_date: '2026-12-21T23:43:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 692000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 7: Rook on 1 HP moved 5 ft a turn for three rounds while others fell. The retreat picks the farthest cell within one move, so a corner traps it. It should head for a way out (door, unrevealed edge) or drink a potion, dash, or fight when cornered.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A hurt bot in a room with a door uses its full move toward the way out, and fights when cornered
<!-- AC:END -->
