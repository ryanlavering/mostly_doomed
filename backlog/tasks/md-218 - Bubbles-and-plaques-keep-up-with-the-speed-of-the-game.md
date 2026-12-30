---
id: MD-218
title: Bubbles and plaques keep up with the speed of the game
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 218000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
With MD-210 and MD-214 play waits for every bubble and plaque, for as long in a Ludicrous game as in a normal one. A stop in a town, with much to look at, stood still for most of a minute. Found by the full test run (tests/shops.spec.mjs).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The time follows the bot speed as other waits do: half at Faster, 15% at Ludicrous, 0.6 s at least. Slow, Normal and Fast are as before.
A plaque that only shows what anybody sees on a thing (nothing was found) no longer holds play at all, and gives way to the next words. Only finds and speech do. Measured in one scene at Faster: the first blows came after 76 s before the plaques and 96 s with them.
Tests: `tests/table-moments.spec.mjs`, `tests/shops.spec.mjs`.
<!-- SECTION:NOTES:END -->
