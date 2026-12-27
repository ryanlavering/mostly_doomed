---
id: MD-125
title: 'Elves shrug off a ghoul, and monster saves stay with the DM'
status: Done
assignee: []
created_date: '2026-12-27T03:00:00Z'
labels:
  - rules
dependencies: []
ordinal: 125000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found while playing the example round for the guide (MD-124):

- A ghoul's claws asked an elf for the save against paralysis. The words of the attack leave elves and the undead alone.
- What a monster rolled for a save, with its modifier, went to every player's log as "Roll: d20".
- The Book's page of the giant fly held 139 KB of magic items.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
`spared()` in `src/rulesets/5e/conditions.js` reads "other than an elf or undead", "a humanoid" and "Medium or smaller" from the attack; a half-elf is not spared. A monster's save is marked `foe` in the DM's own log and is not told to the table; the log still says who saved. Tests: `table-conditions`, `table-cast`, `book`.
<!-- SECTION:NOTES:END -->
