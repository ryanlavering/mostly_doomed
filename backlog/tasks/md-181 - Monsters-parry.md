---
id: MD-181
title: 'Monsters parry'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 181000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Family 7 of docs/design/monster-abilities.md: Parry (bandit captain, noble, knight, gladiator, erinyes, marilith).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A melee hit that the extra armour turns into a miss is parried: the reaction is spent (`g/parry`), the log says "(parried)". Not against ranged attacks, a natural 20, an attacker it does not see, or when it can do nothing. `threat.offturn(name)` in the rule set, `src/table/offturn.js`. Always used when it helps. Tests: `tests/table-offturn.spec.mjs`.
<!-- SECTION:NOTES:END -->
