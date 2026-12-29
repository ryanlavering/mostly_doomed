---
id: MD-155
title: 'Monsters do what their rules say when they are hurt: Undead Fortitude, Relentless, Regeneration, bodies that burn'
status: Done
assignee: []
created_date: '2026-12-29T00:30:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 155000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the sweep of monster abilities (MD-147), family 2: what happens when a monster is hurt or would drop to 0 hit points. Seen at low levels (zombies, boars).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Zombie, Ogre Zombie: a Constitution save (DC 5 + the damage) to stay at 1 hit point; none against radiant damage or a critical hit.
- Boar, Giant Boar, Wereboar: once, a blow of at most 7, 10 or 14 that would fell them leaves 1.
- Troll, Vampire, Vampire Spawn, Oni, Shield Guardian: wounds close at the start of the turn; fire or acid stops a troll's for one turn, radiant a vampire's. Players see only that it heals (house rule as before).
- Azer, Salamander, Remorhaz, Fire Elemental, Black Pudding: who hits them in melee from within 5 ft takes the damage.
- A number the DM sets by hand is final: no save is rolled against it.
- Left out: a troll getting up again at 0, weapons that corrode, the second edition's own traits.

Tests: tests/table-hardy.spec.mjs.
<!-- SECTION:NOTES:END -->
