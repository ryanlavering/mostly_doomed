---
id: MD-232
title: 'Monsters cast Entangle, Faerie Fire and Sleep'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: high
ordinal: 232000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Part of MD-147: druids, dryads and unicorns hold a group with vines, drow and driders outline the party in light, night hags, oni, spirit nagas and dust mephits put the weakest to sleep.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The same effects as for heroes (src/table/boons.js, mire.js), planned by bestHinder in src/table/castplan.js, concentration in src/table/foecast.js. Vines and light need at least two heroes in reach, Sleep only enough dice. Tests: two MD-232 tests in tests/table-foecast.spec.mjs.
<!-- SECTION:NOTES:END -->
