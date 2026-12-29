---
id: MD-176
title: Walking behind cover is smooth
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
dependencies: []
priority: medium
ordinal: 176000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "How do the players look when they move behind/through 2x2 cover?" Standing was right, but half way between the two rows a token lay wholly on top of the piece and then jumped behind it: what cover hides was cut per square.
<!-- SECTION:DESCRIPTION:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
What cover hides goes with the token now: its lower 7/16, wherever it has got to (`bandOf` in `src/map/tiles.js`, used in `src/map/mappane.js`). For all cover, not only the large pieces. Test: `tests/map-tiles.spec.mjs` "MD-172, MD-176".
<!-- SECTION:FINAL_SUMMARY:END -->
