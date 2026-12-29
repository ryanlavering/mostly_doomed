---
id: MD-174
title: 'Large pieces of 2 by 2 squares: fountains, statues, trees'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
dependencies: []
priority: medium
ordinal: 174000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "We can consider adding some 2x2 larger tiles like fountains, statues, etc."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- The owner said yes to the mock-up (2026-12-29). Fountains in street markets, an angel or a dry fountain in ruined keeps, a sarcophagus or a spiral statue in crypts, two kinds of tree in forests. Art: Dungeon Crawl (CC0), written as dots by `scripts/art/build-cover.py`.
- Nothing is stored: a block of two by two squares of cover with no other cover beside it is drawn as one large thing (`largeOf` in `src/map/tiles.js`), told by the squares shown alone. Before all four are seen it looks like ordinary cover. One painted by hand works too.
- `large` in `src/map/gen.js` lays them, off the walls and with a clear square all round. Fountains and sarcophagi are half cover, statues and trees three quarters; one can still walk through, like any cover.
- Forests have a kit of their own (`wood`); forests visited before keep the old one.
- Tests: "MD-174" in `tests/map-tiles.spec.mjs` and `tests/map-gen.spec.mjs`.
<!-- SECTION:NOTES:END -->
