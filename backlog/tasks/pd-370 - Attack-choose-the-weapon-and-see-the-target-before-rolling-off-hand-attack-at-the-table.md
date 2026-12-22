---
id: PD-370
title: >-
  Attack: choose the weapon and see the target before rolling; off-hand attack
  at the table
status: To Do
assignee: []
created_date: '2026-12-22T03:45:00Z'
updated_date: '2026-12-22T04:10:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 696000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Runs 8 and 9: Attack rolls at once with the first weapon in hand and the nearest foe, with no way to choose between two held weapons (matters now that silvered and magic weapons count) and no preview, so a mistap attacks. An off-hand attack takes 6 taps through the sheet and leaves no hit or miss line. The sheet's Items tab also shows the old hand state until the next tap after a change made at the table.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Before rolling, the strip shows weapon and target and lets both be changed; at most 2 taps for the usual attack
- [ ] #2 The off-hand attack is offered as a bonus action when two light weapons are held, with a line in the event list
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Run 9 referee: a thrown weapon between its normal and long range (dagger 20/60, shortbow 80/320) should be allowed with disadvantage; the table refuses anything past normal range. Include it here with the target preview.
<!-- SECTION:NOTES:END -->
