---
id: MD-67
title: 'Full auto calls off a fight whose foes have gone out of sight'
status: Done
assignee: []
created_date: '2026-12-25T15:00:00Z'
updated_date: '2026-12-25T15:10:00Z'
labels:
  - bug
dependencies: []
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest: a fight against mephits nobody saw any more reached round 94. Only the DM's button "End the fight" ended such a fight, and in Full auto nobody presses it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
After three rounds without a foe in sight the fight ends by itself; whoever got away gives no XP and starts a new fight when met again. tests/table-lurk.spec.mjs: 'by itself such a fight ends after three rounds', 'Full auto: a fight whose last foe has gone out of sight…'.
<!-- SECTION:NOTES:END -->
