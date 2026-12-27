---
id: MD-135
title: 'Change what Get doomed already! rolled before playing'
status: To Do
assignee: []
created_date: '2026-12-27T08:10:00Z'
labels:
  - ui
dependencies: []
priority: medium
ordinal: 135000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "It would be nice later to be able to edit the values before final play."

Design notes (not started):

- Tapping anything on the card stops the clock, as Pause does; nothing starts while somebody is choosing.
- Each value on the card is its own button: danger, place, time of day and the like open the same choices New game has; a hero can be rolled again alone or swapped for one of your own.
- What was chosen is kept by Reroll (a small lock on it, a tap lets go); the rest is rolled again.
- The rules (D&D or second edition) could be one of the values; changing them rolls new heroes.
- The offer is plain data until Play (doom.js, rollOffer), so changing a value only changes the offer; a new place redraws the map.
<!-- SECTION:DESCRIPTION:END -->
