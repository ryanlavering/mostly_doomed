---
id: MD-132
title: 'Monsters may flee when their leader falls'
status: To Do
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
