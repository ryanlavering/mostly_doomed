---
id: MD-128
title: '"Get doomed already!": one button to a running game'
status: Done
assignee: []
created_date: '2026-12-27T07:00:00Z'
labels:
  - ui
dependencies: []
ordinal: 128000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner: one click that rolls everything, difficulty too. A card shows the starting map, the heroes and the difficulty. Play is the default and starts by itself after about ten seconds; Pause gives time to read; Reroll throws it all away and rolls a new card with a fresh ten seconds; a back button leads to the start menu. On the start screen it stands where Continue does.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
`src/game/doom.js` rolls an offer as plain data and draws the card; nothing is made (no hero, no table) until Play. The clock stands still while the page is hidden. With a game in progress the gold button stays Continue and this one stands under it; Play then puts that game under Saved games first. A game with friends is asked about before it is left.

The odds of the difficulty are `ODDS` in the same file.

Tests: `doom`, `play-flow`.

To look at: is ten seconds right, and does the card tell enough?

Owner, 2026-12-31 (1.0 review): ten seconds is right and the card tells enough.
<!-- SECTION:NOTES:END -->
