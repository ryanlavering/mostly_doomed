---
id: MD-241
title: 'Monsters cast Counterspell'
status: To Do
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: high
ordinal: 241000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-147: Mage, Archmage and Lich have it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Reaction and a 3rd-level slot against a spell of 2nd level or higher within 60 ft in sight; above 3rd level a check against 10 + its level. First for spells that lay an area or call for a save, and Magic Missile.
Plan (2027-01-01): every hero's spell, by a person or a bot, reaches the table as `g/cast` and then `g/tpl` (castrun.js castAt, castTemplate). Only the DM's device knows a monster's slots, so it alone decides: on a fresh `g/tpl` by a hero, of 2nd level or higher, with no save rolled yet, a monster that has the spell, a slot and its reaction, and sees the caster within 60 ft, may counter (new pure file beside rebuke.js; new op that takes the area away, spends the reaction, tells a `spell` event). To settle first: who rolls the saves and when (tickCast), so nothing lands before the answer; that the level of the spell is on the `g/tpl`. Monsters' slots left stay hidden. The hero's slot stays spent, as in the book.
<!-- SECTION:NOTES:END -->
