---
id: PD-374
title: >-
  Try the lock uses the character: their Dexterity and thieves' tools, a DC the
  DM can set, and a line in the rolls
status: Review Complete
assignee: []
created_date: '2026-12-22T06:11:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 700000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 023: 'Try the lock' rolls d20+3 against a fixed 13 for anyone (src/map/mappane.js:78), whatever the sheet says.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The roll uses the sheet's Dexterity, plus proficiency with thieves' tools
- [x] #2 The DM can set the DC
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: used in and outside a fight in playtest 15. The first try ignored Dexterity (fixed in b2a7510, retested). One DC per map, default 13.
<!-- SECTION:NOTES:END -->

2026-12-22, owner: difficulty per lock. Each locked door has its own DC under the map tools (empty = the DC of the whole map); saved maps keep them.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-locks.
