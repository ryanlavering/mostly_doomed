---
id: MD-190
title: 'Reckless Attack: a barbarian gets advantage, and so do their foes'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 190000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The sheet had a Reckless switch for barbarians that gave them advantage; at the table their foes got nothing for it, and bots never used it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A barbarian from level 2 may choose it on their own turn before the first blow (button "Reckless", costs nothing): advantage on Strength melee attacks this turn, and everybody has advantage against them until their next turn. Same step as the monsters' (`g/stance {act: 'reckless'}`, MD-189); who may is `turn.reckless(cls, level)` of the rule set; attacks carry `str`. When the switch on the sheet is on at the first blow of the turn, the table takes it over and switches it off there. Bots: with Strength in melee, not when they have advantage anyway, never with three foes at their side, and only above half their hit points, or above a quarter while raging. Tests: `tests/table-reckless.spec.mjs`.
<!-- SECTION:NOTES:END -->
