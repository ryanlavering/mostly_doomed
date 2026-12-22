---
id: PD-366
title: Badly hurt bots flee properly instead of shuffling 5 ft
status: In Progress
assignee:
  - '@cleanup-35f0f2'
created_date: '2026-12-21T23:43:00Z'
updated_date: '2026-12-22T06:10:00Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'pretty_dice backlog status' [35f0f2] (4ad60830), branch v5.1-cleanup, worktree pretty_dice-cleanup.
<!-- SECTION:NOTES:END -->
