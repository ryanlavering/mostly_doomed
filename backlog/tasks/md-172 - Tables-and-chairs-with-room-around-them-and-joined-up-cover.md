---
id: MD-172
title: 'Tables and chairs with room around them, and joined-up cover'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 172000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Do we have different cover art from our art packs? What about connected cover tiles? Tables and chairs look okay-ish, but should probably be spaced at least one tile from others (up to three may touch in a line)"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Done: spacing in new taverns and upper floors (`LINES`, `apart` in `src/map/gen.js`; test "MD-172" in `tests/map-gen.spec.mjs`). Maps drawn before keep their furniture.
- Look: the owner chose C, Tiny Dungeon's pieces (2026-12-29). `scripts/art/build-cover.py` writes them as dots into `src/map/art/cover.js` (toned down to 80 %, half cover cut lower); `FROM_PACK` in `src/map/tiles.js` says which stand for what. Rocks, bushes, stalagmites and statues stay our own.
- Tables join along the squares that are shown (`joinOf`); a square nobody has seen ends them. Cabinets, barrels, sacks and graves stay single.
- Whoever stands there is covered only by the lower 7 dots of 16 of a pack piece (`LOW`).
- Tests: "MD-172" in `tests/map-tiles.spec.mjs` and `tests/map-gen.spec.mjs`.
<!-- SECTION:NOTES:END -->
