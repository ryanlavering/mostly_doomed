---
id: MD-236
title: 'Secret rooms with a hint and a rich prize'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 236000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Secret doors: If the map has one, it should have a hint in a monument or dialogue that bots can detect to try more perception checks. Once a secret door is found the party definitely wants to get through. Inside should be a legitimately secret space with a guaranteed reward of high value. Even end-game stuff can show up here."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/map/vault.js (the room, the hint), src/table/secrets.js (the bots), vaultPrizes in src/map/treasure.js, house rule `vault`. About 2 in 5 built maps and 1 in 4 caves. Tests: tests/table-secrets.spec.mjs, one of them from the hint to the chest in Full auto. D405.
<!-- SECTION:NOTES:END -->
