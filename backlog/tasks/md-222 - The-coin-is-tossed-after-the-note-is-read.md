---
id: MD-222
title: 'The coin is tossed after the note is read'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 222000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "I don't think the players got the gold, or if they did It should show up after the note is read (note disappears, then gold coin flip animation and then moving again. Give a tiny beat of time between the note disappearing and the coin flipping."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The gold did reach the purse, but the coin was tossed at the moment the note opened and nobody saw it. Now: the note goes, a beat of 0.45 s, the coin, and play waits until it is down (shorter at Faster and Ludicrous). The same for people who hand over money. A trader is as before.
The log shows found money at the end of the line ("+65 gp"). A price on a sign no longer tosses a coin.
Tests: `tests/table-moments.spec.mjs`.
<!-- SECTION:NOTES:END -->
