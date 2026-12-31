---
id: MD-260
title: 'Characters who are down are drawn in grey'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 260000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Character tokens that are down should be drawn with a grayed tone, for visual indication that they are down."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Picture, emoji, letters or own image, for characters and allies, from the moment the blow lands until they are up again. By canvas blending, which Safari has. src/map/tokenpic.js (fade), src/map/mappane.js. Test: tests/map-pictures.spec.mjs (MD-260).
<!-- SECTION:NOTES:END -->
