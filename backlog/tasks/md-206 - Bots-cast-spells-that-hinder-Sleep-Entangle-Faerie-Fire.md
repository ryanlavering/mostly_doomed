---
id: MD-206
title: 'Bots cast spells that hinder: Sleep, Entangle, Faerie Fire'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 206000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bot wizards, druids and bards knew Sleep, Entangle and Faerie Fire and never cast them. Cast by a person, the table took the saves and left the rest to the DM.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The three are effects beside Bane (`BOONS` in src/table/boons.js), for people and bots alike. Entangle: restrained, out with an action and a Strength check, over with the caster's concentration. Faerie Fire: advantage on every attack, and being invisible is no help. Sleep: no save; the DM's device counts 5d8 hit points (2d8 more for each higher slot), weakest first, not the undead, elves or whoever cannot be charmed; a sleeper is unconscious and prone, and wakes from damage or when a friend spends an action to shake them.
Bots (`bestHinder`, src/table/castplan.js) weigh them against damage in the first three rounds, never over a friend, and leave sleepers alone while another foe is up. Monsters shake a friend awake or tear at the vines when there is nobody to hit. Sleep moved up the wizard's list, so it is ready at level 1.
Found by the test: a caster asleep in their own spell kept everybody after them awake.
Left: Entangle does not make its ground difficult; Web, Hold Person, Hideous Laughter and Command leave nothing yet.
Test: `tests/table-hinder.spec.mjs`.
<!-- SECTION:NOTES:END -->
