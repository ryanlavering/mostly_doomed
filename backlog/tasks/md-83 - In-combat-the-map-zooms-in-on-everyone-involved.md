---
id: MD-83
title: 'In combat the map zooms in on everyone involved'
status: Done
assignee: []
created_date: '2026-12-26T00:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "In combat, zoom in if everyone involved is in the screen."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The map comes as close as it can (at most 56 px a square) with everybody in the fight whom the viewer sees in view, at most once a turn; at once wider when somebody is out of view; back to the opening size when they are too far apart or the fight is over. On a turn of one's own the squares within 6 stay in view. A zoom of the person's own is left alone until Fit or another map; a drag until the next turn. src/map/frame.js (pure), mappane.js (frame, glideTo); tests/map-frame.spec.mjs.
<!-- SECTION:NOTES:END -->
