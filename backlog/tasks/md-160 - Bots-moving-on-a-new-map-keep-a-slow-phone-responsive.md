---
id: MD-160
title: Bots moving on a new map keep a slow phone responsive
status: Done
assignee: []
created_date: '2026-12-29T06:00:00Z'
labels:
  - bug
  - speed
  - phone
dependencies: []
priority: high
ordinal: 160000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "On slower devices, characters moving around a new map scene can be pretty laggy for bit until the system catches up. I'm not sure how better to explain or how we could mitigate."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Every step of every token redrew the whole page at once, closed pages too, so a slow device fell behind. Changes that come close together are now drawn together, in the next frame, and a slow drawing leaves at least as much time free as it took (250 ms at most).
- The party page and the turns page are built only while they are open.
- What a token sees is remembered for the same map and place (src/map/los.js), and a sheet's attacks and spells for the same sheet and packs (src/hostapi.js).
- Measured in Chromium slowed down 6 times, two seeds, 8 s after a scene opens (scenes differ between runs): 10 and 27 frames before, 70 and 183 after; longest pause 3.8 and 2.9 s before, 0.9 and 0.7 s after. Not measured on a real phone.
- Found on the way: the S on a secret door (the DM's map) stood a little to the side or not, by what was drawn before it. It is in the middle now.
- Found on the way: who moved while the map still zoomed in on a fight was not followed until something else was drawn, so the map could show the wrong place. When a zoom ends it now looks again.

Tests: tests/table-lag.spec.mjs, tests/map-layers.spec.mjs, tests/map-frame.spec.mjs.
<!-- SECTION:NOTES:END -->
