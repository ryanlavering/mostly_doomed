---
id: MD-81
title: 'Deus ex machina: the starting points go by the danger'
status: Done
assignee: []
created_date: '2026-12-25T22:00:00Z'
labels:
  - rules
dependencies:
  - MD-51
ordinal: 81000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "DeM starting points should scale with difficulty. 3, 3, 2, 1, 0".
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Easy 3, Medium 3, Hard 2, Deadly 1, Doomed 0, by the danger when the game's first scene opens; moving the slider later changes nothing in hand. Still one more for every 5 scenes survived, at most 3 held, at every danger. Games already past their first scene keep what they have. src/table/deus.js (START_POINTS, tickPoints), trail.js (g/deus {start}); tests/deus.spec.mjs "MD-81".
<!-- SECTION:NOTES:END -->
