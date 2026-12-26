---
id: MD-89
title: 'Monsters nobody sees mill about in free movement'
status: Done
assignee: []
created_date: '2026-12-26T06:20:00Z'
labels:
  - rules
dependencies: []
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Monsters that can't be seen should get to move during free movement, too. In general they should mill about, wandering in mostly random directions unless they are guarding something."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A round for the hidden monsters each time the party has made as many moves as it has people up. A pack (same kind) goes one way together, turns now and then, rests now and then, at most half its speed a round, and opens no door. One that walks into view comes onto the board and the fight begins. Those that guard the prize or a captive, a boss with its helpers, and an ambush stay where they are. Only monsters Populate or a rolled scene hid, and only while monsters play themselves; those the DM hid by hand stay. House rule "Monsters nobody sees, while the party explores". Nothing of it leaves the DM's device. src/map/mill.js (pure), mappane.js millTick; tests/map-mill.spec.mjs.

Tested: tests/map-mill.spec.mjs
<!-- SECTION:NOTES:END -->
