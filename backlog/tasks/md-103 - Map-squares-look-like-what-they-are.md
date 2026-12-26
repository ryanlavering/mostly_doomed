---
id: MD-103
title: 'Map squares look like what they are'
status: Done
assignee: []
created_date: '2026-12-26T09:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "it's hard to differentiate cover from water. Is there a way we can make the map tiles visually indicate a little more about themselves without giving up our great 8-bit / chunky grid vibe. I'm thinking like subtle "3d" inset to water tiles, with a subtle wavy texture applied to the blank blue."
<!-- SECTION:DESCRIPTION:END -->

## Notes

`src/map/tiles.js`: each square is pixel art on an 8 by 8 grid, drawn once per size and stamped. Water lies below the floor (shaded far bank, lit near bank, small waves); cover is stone instead of blue, half low and three-quarters tall with a slit; walls have a front towards the room; rough ground has stones; doors have planks, a knob or a lock plate. No edge is drawn beside a square nobody has seen. The paint palette shows the same pictures; the world map uses one colour per kind (cover is stone there too). Test: `tests/map-tiles.spec.mjs`.
