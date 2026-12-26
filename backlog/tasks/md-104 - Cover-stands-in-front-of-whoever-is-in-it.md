---
id: MD-104
title: 'Cover stands in front of whoever is in it; rocks and bushes'
status: Done
assignee: []
created_date: '2026-12-26T10:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 104000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Cover: sprite should render over circle token but below their hit bar. Current 3/4 is not good. Replace with 2 rocks (small in front of big). Small and large cover rocks can be randomly replaced by bushes in all combinations. This is just a visual effect."
<!-- SECTION:DESCRIPTION:END -->

## Notes

Half cover is one small rock or bush, three-quarters a small one in front of a big one; which is which comes from the square's place, so it stays the same on every device. The piece is cut out of the board as it looks there (light, dark, seen before) and put over the token; class badge and hit bar come on top; the letters stay in the middle of the token (owner, 2026-12-26: "Don't raise letters on cover. Let them stay as is."). In front of a big creature only its bottom row of squares is drawn over it. Test: `tests/map-tiles.spec.mjs`.

Owner, 2026-12-26: "In caves there are no bushes, so we should have stalagmites instead." And: "in streets/warehouses we have bushes and crates. Tables and chairs in taverns, etc." Each place has a kit of two pieces (`KITS` in `src/map/tiles.js`, `kit` in the public mood): caves and mines rocks and stalagmites, streets crates and bushes, warehouses and cellars crates and barrels, taverns and upper floors tables and chairs, ruined keeps statues and bushes (owner), crypts rocks and gravestones, sewers rocks and barrels, everything outdoors and maps drawn by hand rocks and bushes. A map made before this keeps rocks and bushes.
