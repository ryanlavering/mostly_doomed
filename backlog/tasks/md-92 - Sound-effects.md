---
id: MD-92
title: 'Sound effects'
status: Done
assignee: []
created_date: '2026-12-26T06:50:00Z'
labels:
  - feature
dependencies: []
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "It would be nice to have sound effects in the game."

Proposed: short sounds made in the browser (Web Audio), so no files to load and no licences: dice, a hit by kind of weapon or damage, a miss, a critical, a spell, healing, somebody down, dead, a door, treasure, the start and the end of a fight, a level gained. Off/low/full in Settings and a quick mute; a phone only allows sound after the first tap. Only for what this viewer sees or is told: no sound may give away a hidden monster. At Faster and Ludicrous speed fewer of them, never a wall of noise.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Tested: tests/table-sound.spec.mjs. Sounds are made in the page (Web Audio), no files. Menu: Sound low (default), full, off. A sound of something the player cannot see is not played.
<!-- SECTION:NOTES:END -->
