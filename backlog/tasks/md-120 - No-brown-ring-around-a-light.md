---
id: MD-120
title: 'No brown ring around a light'
status: Done
assignee: []
created_date: '2026-12-27T01:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 120000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "A player with a torch seems to have a light shadow ring around them. What's that?" (It was the Light spell.)
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The dim half of a light was drawn blue near the dark and flat black elsewhere, and the glow of the Light spell ended in orange: a brown ring between the bright part and the blue. Now the blue grows step by step from the bright part to the dark (src/map/mappane.js, dimness in src/map/light.js), and the glow of the spell stays cold.

Tested: tests/light.spec.mjs
<!-- SECTION:NOTES:END -->
