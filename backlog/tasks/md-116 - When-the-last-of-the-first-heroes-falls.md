---
id: MD-116
title: 'When the last of the first heroes falls'
status: Done
assignee: []
created_date: '2026-12-26T21:00:00Z'
labels:
  - feature
dependencies:
  - MD-95
ordinal: 116000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Should we consider the game ended if the last original hero falls, or continue until the entire exi[s]ting party is gone?"
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- Play goes on until the whole party is gone. When the last of those who set out dies and others live, the log says so, and the score sheet has "Maps the first heroes saw".
- The first heroes: whoever was on the map before the first fight was won, the first map left or the first hero lost.
- House rule "The game ends": when the whole party is dead (default), or when the last of the first heroes is dead. With the second, play stops at a Game over panel that also offers "Play on" (this table then goes on until the whole party is dead).
- Games begun before this do not know who set out, so nothing is said there.

Tests: `tests/table-tally.spec.mjs`, `tests/table-house.spec.mjs`.
