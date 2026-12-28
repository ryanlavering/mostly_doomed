---
id: MD-150
title: 'Monsters: breath weapons and other area actions, with recharge'
status: Done
assignee: []
created_date: '2026-12-28T21:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 150000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the sweep of MD-147: the one mechanism that most monsters lack. Area actions with a save (breath weapons, mephits, screeches, spores), Recharge 5-6 and n/Day, the bots' choice of when and where. Second-edition creatures should be able to use the same way.
<!-- SECTION:DESCRIPTION:END -->

## Notes

51 monsters use their breath weapons and like actions: cones and lines with a save, damage or a condition, the recharge die once a turn. Monsters the game plays aim where it hits the most heroes and none of their own; a DM who plays the monster gets a button beside Attack and points it on the map. Players are not told whether it is ready. Left to the DM: breaths that only put to sleep, push, slow or weaken, and areas of another shape (spores, screeches, stench). n/Day actions and second-edition creatures are not done. Tests: `tests/table-breath.spec.mjs`.
