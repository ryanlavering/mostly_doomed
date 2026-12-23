---
id: PD-335
title: >-
  Sample maps: three indoor and three outdoor premade scenes (pick in the DM map
  pane)
status: Review Complete
assignee: []
created_date: '2026-12-19T01:19:00Z'
updated_date: '2026-12-19T18:53:00Z'
labels:
  - v5.1
  - dm-kit
  - owner-feedback
dependencies: []
ordinal: 619000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner request 2026-12-18. In lieu of a full map generator (PD-327) and for simpler starts and a later tutorial: six premade sample maps built from the existing map cell kinds. Indoor: tavern, crypt, goblin cave. Outdoor: forest crossroads, river bridge, graveyard. Code: src/map/samples.js (ASCII-authored, decode to the 5.2 map format); picker in src/map/mappane.js; tests tests/map-samples.spec.mjs. Design note: no new cell kinds; trees/boulders/cliffs are solid, bushes cover, bridge is floor over water. Possible later extension: visual-only terrain art for trees, bridges, cliffs.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-18: src/map/samples.js, Sample map picker in mappane.js (replace asks first), tests/map-samples.spec.mjs + a UI test in table-map-ui.spec.mjs. Screenshots in test-results/shots/map-sample-*.png.

Owner 2026-12-19: placement tools on the map (PD-338) are how features, NPCs, rewards, monsters and sample-map contents get onto the map; party starts just inside the entry door by default.

Owner 2026-12-19: visibility is key. Sample maps start with unexplored areas hidden; DM 'auto unhide' by player line of sight (see the map visibility card).
<!-- SECTION:NOTES:END -->

Owner, 2026-12-23 (review page): the maps, built and rolled: "Good".
