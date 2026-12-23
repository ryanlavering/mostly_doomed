---
id: PD-472
title: 'A die badge on the map shows what was rolled'
status: Needs Review
assignee: []
created_date: '2026-12-23T22:00:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 774000
---

## Description

Owner, 2026-12-23: "On visible rolls, I would like a hex (die) badge with the number rolled on the map that shows up briefly and disappears like the -1/+3 type badges. Do not display if roll is not visible to view (player mode, etc.)"

A gold hexagon over whoever rolled: the total to hit, a check, a death save, a roll from the sheet, breaking free of a grapple. White on a critical hit. It comes from the public events, so a secret roll or a roller in the fog has none for players, nor in the DM's player view. A monster's roll the DM looked at before it counted has none for anybody, changed or not. Not covered: saves (the table only learns passed or failed). House rule: what monsters roll to hit can be hidden. `showDice` in src/table/pops.js. Test: tests/table-house.spec.mjs.
