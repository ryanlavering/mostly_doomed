---
id: PD-418
title: >-
  Spells that hit do more than damage: Ray of Frost, Shocking Grasp, Guiding
  Bolt, Chill Touch
status: Review Complete
assignee: []
created_date: '2026-12-22T10:18:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 719000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while fixing run 12 friction 004 (Vicious Mockery's disadvantage, now in src/table/stance.js as 'mocked'). Attack-roll spells at the table do only damage: Ray of Frost should take 10 ft of speed until the caster's next turn, Shocking Grasp the target's reaction, Guiding Bolt gives the next attack on the target advantage, Chill Touch stops healing. The same kind of timed mark fits.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each rider works at the table, ends when the rules say, and the event list tells it
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: Ray of Frost seen working and ending on time in playtest 15; Chill Touch, Guiding Bolt and Shocking Grasp are covered by specs only (nobody in the test party has them).
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-riders.
