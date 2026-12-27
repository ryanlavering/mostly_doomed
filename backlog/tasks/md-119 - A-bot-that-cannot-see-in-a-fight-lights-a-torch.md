---
id: MD-119
title: 'A bot that cannot see in a fight lights a torch'
status: Done
assignee: []
created_date: '2026-12-27T01:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 119000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "If a bot without dark vision enters a fight and can't see anything, they should stop and light a torch if they have a free hand. (This may use up their action, but they can't fight blind.)"
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A hero played by a bot who stands in the dark and sees no foe uses the turn's action on the Light spell, or on a torch where a hand is free (src/table/botrun.js, strikesLight). Not when a foe is within reach or carries a light, when a friend's light reaches them, when they flee, or when both hands are full.

Tested: tests/light.spec.mjs
<!-- SECTION:NOTES:END -->
