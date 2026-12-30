---
id: MD-191
title: 'Evasion for rogues, monks and assassins; Assassinate'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
  - monsters
dependencies: []
priority: medium
ordinal: 191000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the list in docs/design/monster-abilities.md. Heroes lacked Evasion too: a rogue or monk of level 7 took half of a fireball after a good save, not nothing.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Evasion (rogue and monk from level 7, the Assassin): a Dexterity save for half damage is for nothing, a failed one for half; the log says "(Evasion)". `check.evades(who)` and `check.takes(..., evasive)` of the rule set, `evasive` in src/table/burst.js. Assassinate: advantage in the Assassin's first turn on whoever has not had a turn, which also brings its Sneak Attack. Its critical hits on surprised creatures are not played: heroes are never surprised in this game. Tests: `tests/table-knacks.spec.mjs`.
<!-- SECTION:NOTES:END -->
