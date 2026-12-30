---
id: MD-183
title: 'Statues and sarcophagi block the way'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 183000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Statues and sarcophagi block." (the pieces of two by two squares, MD-174)
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Two new kinds of square, `H` and `T` (`src/map/grid.js`): cover as before (+2, +5), one sees and shoots over it, nobody walks on it. Crypts lay their sarcophagi and spiral statues with them, ruined keeps their angels. Fountains and trees stay walkable.
- Always a clear square all round, so no part of a map is cut off (measured over all layouts and 240 seeds in `tests/map-gen.spec.mjs`).
- Painted by hand: a block of two by two in a crypt or keep becomes solid at the end of the stroke, unless a wall is beside it or somebody stands there (`solidify` in `src/map/tiles.js`).
- Only what blocks is drawn as a statue or sarcophagus. Places made before this show ordinary cover there.
- Tests: "MD-183" in `tests/map-tiles.spec.mjs`, `tests/map-gen.spec.mjs`.
<!-- SECTION:NOTES:END -->
