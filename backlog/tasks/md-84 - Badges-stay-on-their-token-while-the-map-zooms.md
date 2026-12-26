---
id: MD-84
title: 'Badges stay on their token while the map zooms'
status: Done
assignee: []
created_date: '2026-12-26T00:30:00Z'
labels:
  - playtest
dependencies:
  - MD-83
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "After battle auto-zoom. Badges seem to show up in the wrong spot."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The die and damage badges were put on the screen once, where the token was at that moment; when the map then zoomed or slid they stayed behind. They now follow their square every frame, take the size that fits it, and are not seen while it is out of view. src/table/pops.js (placeOf, badge); test: tests/map-frame.spec.mjs "MD-84".
<!-- SECTION:NOTES:END -->
