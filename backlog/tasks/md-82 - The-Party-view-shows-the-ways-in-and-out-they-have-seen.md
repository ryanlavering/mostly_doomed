---
id: MD-82
title: 'The Party view shows the ways in and out they have seen'
status: Done
assignee: []
created_date: '2026-12-25T23:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 82000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Party view should see exit markers they've had in view."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The players' map now carries the ways in and out on squares it shows (`ways`), so the Party view, one character's view and other players' phones draw the same green marks. A way in the fog or behind a secret door is not sent, and the name the DM gave a way never is (the world map has the same rule). src/map/entries.js (seenWays), project.js, pd-game.js (g/map); tests/map-entries.spec.mjs and tests/map-layers.spec.mjs "MD-82".
<!-- SECTION:NOTES:END -->
