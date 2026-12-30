---
id: MD-223
title: 'The coin is tossed over whoever gets the money'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 223000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Coin animations: Whomever gets the money gets the animation. Taking coins or selling items goes to the player; buying goes to the NPC."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Found or sold: over the hero. Bought, or a bed paid for: over the trader; with the shop open, over the trader's line instead of the hero's purse. On the map the coin comes first and the trader's word after it, so that one does not cover the other.
Tests: `tests/table-moments.spec.mjs`, `tests/shops.spec.mjs`.
<!-- SECTION:NOTES:END -->
