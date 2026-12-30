---
id: MD-220
title: 'Long rests at night only, and bots that save their spell slots'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: high
ordinal: 220000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "if the players get a long rest after every battle, they may have too easy a time ... What if we only allowed short rests before nightfall (around 8pm), unless half or more of the party is down. Bots may need to adjust willingness to use up all spell slots (if fight is going well, try to preserve some slots for future fights)"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Between places the party sleeps only from 8 in the evening when somebody is worn, past midnight in any case, or by day when half of the living are down (dying, at 0 HP, or under half HP with no Hit Dice left). Otherwise a short rest of an hour. House rule `nights` brings the old way back.
Bots weigh a slot double by day in a fight that goes well, and keep the last third of their slots then. Healing is never held back.
Tests: `tests/table-onward.spec.mjs`, `tests/table-house.spec.mjs`; whole games in `tests/table-long.spec.mjs`, `tests/shops.spec.mjs`.
<!-- SECTION:NOTES:END -->
