---
id: MD-91
title: 'A new game showed the whole map for a moment'
status: Done
assignee: []
created_date: '2026-12-26T06:40:00Z'
labels:
  - playtest
dependencies: []
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "When starting a new game in party view, I briefly saw full map."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Two causes. Reveal by sight was switched on only once a scene was laid out, so the first map of a new game was published whole (to other players too) and went dark a moment later: a rolled scene now switches it on before the map goes out (encpane.js enterMap). And while the new map was on the DM's device but not published, the Party view drew the DM's own: it is dark now (mappane.js renderMap). tests/map-noflash.spec.mjs.

Tested: tests/map-noflash.spec.mjs (fails on the code before)
<!-- SECTION:NOTES:END -->
