---
id: MD-130
title: 'Torches side by side are no brighter than one; wall tops stay dark'
status: Done
assignee: []
created_date: '2026-12-27T05:45:00Z'
labels:
  - map
dependencies: []
ordinal: 130000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, with a picture of a crypt washed out in orange: "Stacked torches get too bright. And torches and lights shouldn't light wall tops."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Lights go onto one black sheet where the brighter one counts, then over the map (`drawDark` in `src/map/mappane.js`). The top of a wall in sight keeps the blue of the night. The DM's view shows the walls as before, without the glow on them.

Test: `light` ("four torches in a heap").
<!-- SECTION:NOTES:END -->
