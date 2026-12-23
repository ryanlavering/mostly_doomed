---
id: PD-419
title: The DM chooses a monster's attack and target
status: Review Complete
assignee: []
created_date: '2026-12-22T10:32:00Z'
updated_date: '2026-12-22T10:49:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 720000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 12, actions 011 and 018. With monster autopilot off the DM can only move a monster; the app then picks its attack and target, and always skips a fallen character (a DM may well want the finishing blow). pickAttack (src/table/attack.js) only lists attacks from a sheet. Also: the Damage control has no 'critical' for a character at 0 HP (two failed saves), and a monster placed by Populate shows 'No stat block for this one'.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With autopilot off the strip offers the monster's attacks and targets, fallen characters included, rolled as a bot's attack is
- [x] #2 A hit on a character at 0 HP counts one failed death save, two when critical
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The strip offers a monster's attacks and targets when autopilot is off (src/table/attack.js, now.js, nowpane.js). The fallen are listed last as (down) and only hit when chosen; attacks on them have advantage, and a hit from 5 ft is critical: two failed saves. Not done: a second attack for monsters with Multiattack, 'critical' in the Damage control, the stat block of a monster placed by Populate.
2026-12-22: used in playtests 13 and 14. Not done: Multiattack, a critical choice in Damage control.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-stance.
