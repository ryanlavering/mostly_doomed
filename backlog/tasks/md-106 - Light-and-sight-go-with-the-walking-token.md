---
id: MD-106
title: 'Light and sight go with the walking token'
status: Done
assignee: []
created_date: '2026-12-26T12:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Torch and dark vision should update each token position as they move. Now they jump in live version."
<!-- SECTION:DESCRIPTION:END -->

## Notes

A walk is in the state at once and drawn over some seconds; light, darkvision and view were drawn from where the walk ends. Now they are drawn from the square each walker has got to (`onTheWay` in `src/map/motion.js`), and the glow glides with the token. A square that has just become known stays black until somebody has come to where it is seen (`src/map/unveil.js`), on lit maps too. Only the picture: the rules use the state, as before. With motion off nothing changes. Test: `tests/map-unveil.spec.mjs`.
