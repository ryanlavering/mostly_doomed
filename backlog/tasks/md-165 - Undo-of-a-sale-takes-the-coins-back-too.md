---
id: MD-165
title: Undo of a sale takes the coins back too
status: Done
assignee: []
created_date: '2026-12-29T22:00:00Z'
labels:
  - bug
  - shops
dependencies: []
priority: high
ordinal: 165000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by a full test run: now and then, Undo after a sale gave the thing back and left the coins in the purse.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Undo takes back the coins of every deal later than its snapshot. On a fast device both fell into the same millisecond, and the deal did not count as later. The same held for coins and things picked up.
- Snapshots, deals and finds now get times that never repeat on a device (src/table/later.js).

Tests: tests/shops.spec.mjs, with the clock standing still.
<!-- SECTION:NOTES:END -->
