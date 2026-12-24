---
id: MD-31
title: Coming round onto an old map, with new enemies
status: Done
assignee: []
created_date: '2026-12-24T07:40:00Z'
updated_date: '2026-12-24T19:10:00Z'
labels:
  - maps
dependencies:
  - MD-5
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "if we keep a real larger map in memory, the players could also end up looping back onto their own map with new enemies placed."

Walking in a circle leads back to a map they know, entered from another side. The map is as they left it, but time has passed: new monsters may have moved in. To settle in the design: how long it takes before a place fills up again, and whether going straight back finds it quiet.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner 2026-12-24: quiet until a long rest, then half the time; monsters and treasure one danger level lower. House rule refill. tests/table-journey.spec.mjs (moved in, new guests, one level easier).
<!-- SECTION:NOTES:END -->
