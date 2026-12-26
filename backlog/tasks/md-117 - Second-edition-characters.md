---
id: MD-117
title: 'Second-edition characters'
status: Done
assignee: []
created_date: '2026-12-26T23:30:00Z'
labels:
  - feature
dependencies:
  - MD-114
ordinal: 117000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 2 of `docs/design/second-edition.md` (MD-76). Owner, 2026-12-26: "I'd like to try pathfinder rules if we can."
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- Fighter, rogue, cleric and wizard, levels 1 to 4, eight ancestries, thirteen backgrounds, 20 weapons, 11 armors. Quick create spends the attributes as a player of that class would.
- The table takes AC, speed, attacks, agile and reach from this sheet; a critical doubles all of the damage, a deadly weapon adds a die.
- No screen offers it yet: monsters (step 3) and New game (step 4) come first.

Test: `tests/pf2-sheet.spec.mjs`.
