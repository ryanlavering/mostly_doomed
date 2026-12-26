---
id: MD-110
title: 'Back to a shop for potions and better gear'
status: Done
assignee: []
created_date: '2026-12-26T19:00:00Z'
labels:
  - feature
dependencies:
  - MD-108
ordinal: 110000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rest of MD-108. Owner, 2026-12-26: "Do the bo[t]s know how to go back to a merchant to buy more torches (or other gear) if they run out? [...] Remember closest shop for each item seen."
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- On every difficulty, a party of bots goes back to a shop it has seen when somebody would buy a healing potion or better gear there and has the coins. The rule set's own shopping rule (`src/rulesets/5e/shopping.js`) says what, the same one bots follow at the counter.
- Torches still come first, from up to 4 places away. For the rest the shop must be at most 2 places away. The limit of 4 trips to one shop holds for all of them.
- The log and the choice of ways say what for: "for a potion of healing", "for better gear". The world map also names the nearest shop with healing potions.
- House rule "Back to a shop": for torches, potions and better gear (default), only for torches, never.

Tests: `tests/torches.spec.mjs`, `tests/table-house.spec.mjs`.
