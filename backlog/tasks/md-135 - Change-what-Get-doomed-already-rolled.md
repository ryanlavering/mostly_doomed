---
id: MD-135
title: 'Change what Get doomed already! rolled before playing'
status: Done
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-28 (src/game/doom.js). The map (or its Change button) and the danger open one page with rules, danger, place, layout, size, time, weather, trouble and prize; each hero opens its own: roll another, pick a class, or one of your own characters. The first entry of a list gives that value back to the dice. No lock buttons: choosing is keeping, and the card says "Reroll keeps: ...". Once something was chosen the clock stays still until Go on.

One of your own characters comes rested and whole; the rolled heroes then come at the level of your own. Other rules roll four new heroes; the button itself always opens with D&D (MD-134).

Tests: tests/doom.spec.mjs (MD-135, three).
<!-- SECTION:NOTES:END -->
