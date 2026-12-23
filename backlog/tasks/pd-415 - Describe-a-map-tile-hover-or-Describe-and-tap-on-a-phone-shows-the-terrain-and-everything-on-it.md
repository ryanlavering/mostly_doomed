---
id: PD-415
title: >-
  Describe a map tile: hover (or Describe and tap on a phone) shows the terrain
  and everything on it
status: Review Complete
assignee: []
created_date: '2026-12-22T06:54:00Z'
updated_date: '2026-12-22T07:34:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 715000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-21: 'We also need a hover-describe tool for map tiles that show all info about the tile and any items or tokens on it.' A phone has no hover, and a tap already selects or moves, so there a Describe button makes taps describe instead.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Hover shows the terrain with its rule, tokens with HP or health band and conditions, rewards, captives and spell areas
- [x] #2 The same is reachable on a phone
- [x] #3 Players see nothing the board does not already send them; the DM also sees hidden tokens, secret doors and hidden squares
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done 2026-12-21: src/map/describe.js (words), src/map/inspect.js (hover, and a Describe button for taps). Spec: tests/map-describe.spec.mjs. Checked in a browser at phone width, not on a real phone.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-describe.
