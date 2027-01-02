---
id: MD-291
title: 'The tooltip of a thing waits until somebody has looked it over'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 291000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: hovering over a waypoint in party view showed the same text as its plaque. Only waypoints already seen should have a visible tooltip.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
In party view and for players, a mouse passing over a thing nobody has looked over yet shows no tooltip. After a look it shows what the plaque said. A tap, and Describe, still answer. People, animals, stalls and goods keep their tooltip, and so does the DM's own view. Tests: two MD-291 tests in tests/room-features.spec.mjs.
<!-- SECTION:NOTES:END -->
