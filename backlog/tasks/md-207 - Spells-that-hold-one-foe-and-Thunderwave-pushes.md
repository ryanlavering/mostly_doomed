---
id: MD-207
title: 'Hold Person, Hideous Laughter, Command, Blindness and Web do what they say; Thunderwave pushes'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 207000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After MD-206 these spells still took a save and left the rest to the DM, and Thunderwave did its damage without the push.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
More effects in `BOONS` (src/table/boons.js), for people and bots. Hold Person (humanoids) and Hold Monster (not the undead) paralyze; Hideous Laughter leaves its target prone without actions; Blindness/Deafness blinds, without concentration. Each allows a new save at the end of the target's turns (`turnBoons`, `boonsDue`), laughter also after every wound, with advantage. Command is always "grovel": prone on its next turn, which is lost. Web works as Entangle does, with a Dexterity save. Higher slots reach one more target each for Hold Person, Hold Monster, Command and Blindness.
The palette offers only targets a spell works on (`takesTo`, src/table/spells.js). Concentration is free again when everybody held has fallen or saved.
Thunderwave (src/table/shove.js) pushes whoever fails 10 ft straight away, as far as there is room, monsters' casts too; it provokes nothing.
Bots cast the holding spells on one tough foe in the first three rounds when that is worth more than damage. Bards, clerics and druids learn Hold Person at 3rd level, wizards Web, after what they learned before.
Left: the ground of Web and Entangle is not difficult, and whoever walks in later is not caught; other words of Command are the DM's.
Test: `tests/table-holds.spec.mjs`.
<!-- SECTION:NOTES:END -->
