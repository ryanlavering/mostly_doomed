---
id: MD-197
title: 'Bot clerics send out a Spiritual Weapon with their bonus action'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 197000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked whether bots take bonus actions (2026-12-30). They do for class features, a second light weapon and Healing Word, but a bot cleric never used Spiritual Weapon.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A bot cleric who has the spell (Life clerics from level 3) casts it when two foes are left or the last one is still fresh, no friend is at half their hit points or less, the cleric is not badly hurt, and a slot stays for healing. It strikes each turn beside the action, for ten rounds, flying 20 feet. `ownBlade` in src/table/foecast.js.
Two faults of the sheet came to light and are fixed for people too: the spell had no damage roll (a hit did 1), and its damage type was not known. A blow of a weapon already in the air costs no slot (`paid`, src/sheetroll.js); a person who strikes again with the sheet's own row still pays each time.
Left: reloading the page forgets a hero's weapon; higher slots add no dice; Hunter's Mark, Shield of Faith, Divine Favor and Mass Healing Word are not cast by bots.
Test: `tests/table-foemend.spec.mjs`.
<!-- SECTION:NOTES:END -->
