---
id: PD-412
title: 'Initiative: keep the score the DM entered, and monsters'' Dexterity on the fallback button'
status: Review Complete
assignee:
  - '@leftovers-b8300b'
created_date: '2026-12-22T06:40:00Z'
labels:
  - v5.1
dependencies: []
priority: low
ordinal: 712000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 017: a monster added with initiative 15 in the tracker was rolled again when the fight started. Found on the way: the fallback Roll initiative button left out the monsters' Dexterity.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A monster's own score in the tracker is used in the fight
- [x] #2 Both ways of rolling add the monster's Dexterity
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'v5.1-e2e playtest backlog cleanup' [b8300b], branch v5.1-leftovers, worktree pretty_dice-leftovers.
Decision: 0 in the tracker means not rolled (Populate scene writes 0). Characters always roll.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): review-gaps.
