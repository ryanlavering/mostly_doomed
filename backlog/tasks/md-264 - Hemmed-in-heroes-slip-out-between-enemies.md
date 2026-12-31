---
id: MD-264
title: 'Hemmed in heroes slip out between enemies'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: high
ordinal: 264000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: enemies seem to walk through players to surround them, and then the player cannot get out of the ring.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Measured in 692 crowded fights: no enemy ever crossed a hero's square (about 14,000 moves); they pass over each other and on the slant between two heroes, both allowed by the book. What was wrong: a badly hurt bot took itself for cornered whenever the enemies could follow, and stayed in 517 of 674 turns with a legal way out. breakOut (src/table/flee.js): Disengage, then to the square where fewer enemies can be beside it next turn. Same fights with and without: wins level, slightly fewer heroes down. Tests: MD-264 in tests/table-bots.spec.mjs. Also: the Story maps list in the Journal no longer folds shut on a redraw (tests/story-maps.spec.mjs), and a page keeps its place when it is redrawn while short (tests/table-menu.spec.mjs).
<!-- SECTION:NOTES:END -->
