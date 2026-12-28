---
id: MD-132
title: 'Monsters may flee when their leader falls'
status: Done
assignee: []
created_date: '2026-12-27T07:30:00Z'
labels:
  - bots
  - rules
dependencies: []
priority: medium
ordinal: 132000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "monster groups often have a leader who is stronger. When the leader is defeated, the rest have a chance to flee, based on (I would guess) a group Constitution saving throw?"

Design notes (not started):

- Which save: suggest Wisdom, not Constitution. Holding your nerve is Wisdom in D&D (fear effects, the 2014 DM guide's optional morale rule: DC 10 Wisdom); second edition: Will. The rule set answers it, not the table.
- One roll for the group or one each: suggest one each, so some run and some stay, told as one line in the log. A single group roll is the simpler choice. To decide.
- Who is the leader: a boss from src/table/boss.js, else the one creature clearly stronger than the rest of its band when the scene is rolled. Kept on the DM's device: players must not learn it before it shows.
- Who never runs: undead, constructs, oozes and other mindless creatures, and whoever guards something.
- When: once, as the leader falls. DC 10, harder to hold when half the group is already down.
- What fleeing does: the way out a badly hurt monster already takes (bots.js, wayOut); opportunity attacks as usual; gone after two turns of running (botrun.js). Check that the party gets XP for those who fled, as for others now.
- House rule: "When a leader falls": some may run (default) / they fight on. The DM of a table with people can overrule it.
<!-- SECTION:DESCRIPTION:END -->

## Notes

Built in `src/table/morale.js`. The leader is the one clearly stronger than the rest (twice the XP; second edition: two levels). As it falls, each of the others makes a Wisdom save, DC 10, 12 with half of them down (second edition: Will, DC 15 and 17). Who fails runs for a way out and leaves the map; with no way out and a hero close it fights on. Undead, constructs, oozes, plants, elementals, swarms and whoever cannot be frightened stay. XP counts for those who ran, as before. House rule "When the leader of the monsters falls". Monsters a DM plays by hand are left alone. Tests: `tests/table-morale.spec.mjs`.
