---
id: PD-263
title: >-
  Game table: shared roll log and roll-mat results (pretty_dice game module on
  the table core)
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies:
  - PD-261
  - PD-262
ordinal: 468000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Write the pretty_dice game module (init/reduce/onLeave, ops g/*): a player's roll becomes an op with set/design reference, tags, settled face values and totals; every device shows who rolled what in the roll log and mat. Share outcomes, not physics frames (dice physics is local and non-deterministic across devices). Honor-system result produced on the roller's device; commit-reveal is a later option. Respect roll tags and the chained-roll/trait pipeline (a trait like Halfling Lucky stays local to the roller; its result is what is shared). Reducer validates ranges.
<!-- SECTION:DESCRIPTION:END -->
