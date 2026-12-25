---
id: MD-32
title: 'Shops and taverns: meeting people without a fight'
status: In Progress
assignee: []
created_date: '2026-12-24T07:40:00Z'
updated_date: '2026-12-25T08:04:00Z'
labels:
  - people
dependencies:
  - MD-25
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "I'd like to eventually add things like shops and taverns where the players can interact with NPCs in a non-combat interaction."

Places with people in them and no fight: talk, ask, buy and sell, rest at an inn. Needs people with a name, a manner and something they want or know (MD-25), a purse and prices, and social checks (Persuasion, Deception, Insight). Must work with a DM who speaks for them and at a Just me table without one. Trade and checks go through the rule set (docs/design/rule-sets.md).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built on branch shops, plan docs/design/shops.md. src/map/traders.js, src/table/trade.js (op g/trade), src/table/tradepane.js, src/table/shopbots.js, src/selling.js, src/rulesets/5e/wares.js and shopping.js; house rule stops. Tests: tests/shops.spec.mjs. A player's own device offers no Undo for a deal; the DM's does.
<!-- SECTION:NOTES:END -->
