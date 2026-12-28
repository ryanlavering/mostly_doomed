---
id: MD-154
title: 'Second edition traders and prices'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 154000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 7b of docs/design/second-edition.md: the traders of a stop have nothing to sell in these rules. Prices and goods from Player Core (numbers only), what a bot buys and sells, beds, coins found scaled to these prices.
<!-- SECTION:DESCRIPTION:END -->

## Notes

A price list of its own (`src/rulesets/pf2/wares.js`): traders, beds, the sheet's store, what things sell for. Healing potions heal 1d8, the greater kind 2d8+5. Coins and treasure found are worth a fifth of 5e's. Bots buy, sell and take up better weapons, armor and shields by these rules. Not here: runes and magic items, scrolls of spells these rules lack. Tests: `tests/pf2-trade.spec.mjs`.
