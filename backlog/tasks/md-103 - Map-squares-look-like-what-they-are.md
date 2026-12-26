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

Owner, 2026-12-25, after seeing it: "The water texture is not good. Too bright and the sunken look is distracting." And: "Tone down both and it might work better. Although I think it breaks the basic tile look. So 3d needs to be super subtle." So the blue is darker, a faint ripple on some squares, one thin line at the far edge; wall fronts, stones, specks and planks are toned down the same way.

Owner, 2026-12-26: "Walls are too subtle now. They should have a higher contrast to their surroundings." Walls are slate, lighter than the floor, with a darker foot and a light far edge; they were nearly black before.
