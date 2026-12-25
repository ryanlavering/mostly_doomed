---
id: MD-69
title: 'There is always a way down from an upper floor'
status: Done
assignee: []
created_date: '2026-12-25T16:20:00Z'
updated_date: '2026-12-25T16:25:00Z'
labels:
  - maps
dependencies: []
ordinal: 69000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest (seed 43): once on the roofs, a party went through ten upper floors in a row. Past an upper floor there are only more of them, and only one reached by its stairs had stairs down.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
An upper floor entered from the side or from above has stairs down as its far way. tests/map-gen.spec.mjs: 'an upper floor always has a way down'.
<!-- SECTION:NOTES:END -->
