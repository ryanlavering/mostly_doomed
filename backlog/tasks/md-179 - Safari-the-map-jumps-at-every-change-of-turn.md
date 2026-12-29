---
id: MD-179
title: 'Safari: the map jumps down a tile and slides back at every change of turn'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 179000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29, after MD-177: "Log wasn't folded and all bots players."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Seen in WebKit only (Playwright's build, run locally; Chromium does not do it). The party row is made anew at each redraw. WebKit lays the page out in two goes and gives a new row no height in the first, so the map had its 62 px too for that moment; a map scrolled to its end was cut back by 62 px, and the view then slid back. The row's slot now keeps the height of what was in it (`putHeld` in `src/table/home.js`).
Checked in WebKit: a fight at the lower end of a map dropped at every turn before, and not once after. Test for what holds it: `tests/map-frame.spec.mjs` (runs in Chromium).
<!-- SECTION:NOTES:END -->
