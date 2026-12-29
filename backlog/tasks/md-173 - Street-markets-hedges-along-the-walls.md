---
id: MD-173
title: 'Street markets: hedges along the walls'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
dependencies: []
priority: medium
ordinal: 173000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "It would be nice if street market type maps had bushes in rows by walls."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `hedges` in `src/map/gen.js`: rows of 3 to 6 squares of half cover along house fronts, with two open squares beside them; the goods stand off the walls.
- `lookOf` in `src/map/tiles.js`: in a street, cover beside a wall that is shown is green, the rest goods; rows of green join to one hedge.
- Tests: "MD-173" in `tests/map-gen.spec.mjs` and `tests/map-tiles.spec.mjs`.
<!-- SECTION:NOTES:END -->
