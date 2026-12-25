---
id: MD-52
title: >-
  Class features, the rest: Wild Shape, a paladin's Channel Divinity,
  inspiration on checks, Patient Defense for bots
status: Done
assignee: []
created_date: '2026-12-25T05:37:00Z'
updated_date: '2026-12-25T07:30:00Z'
labels:
  - rules
dependencies: []
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-50. Wild Shape: a beast's numbers and HP on the token, the druid's back at 0. Paladin: Sacred Weapon, Turn the Unholy (kind 'turn' in src/table/channel.js can carry it). Bardic Inspiration on ability checks: the DC is the DM's, so the die has to be offered without giving it away. Bots: Patient Defense when several foes are close.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Part 1 done: bots take Patient Defense (two foes adjacent when at half HP or less, or three).

Part 2 done: Sacred Weapon and Turn the Unholy (paladin 3, oath Devotion or none named), one shared use; bots turn two or more, take up Sacred Weapon against many.

Part 3 done: inspiration on checks (src/table/inspire.js): the holder answers before the check goes to the DM; a lock or search is asked before the DM device rolls; bots and Full auto use it on a d20 of 12 or less. Not covered: the captive 'Examine' answer at a Just me table.

Part 4 done: Wild Shape. Design at the top of src/table/shape.js; beasts in src/rulesets/5e/shape.js. Choices: in a fight only, and it ends when the fight does (SRD allows hours); one attack a turn (no multiattack); no Bless d4 on the beast's saves. Not covered: a DM rewinding does not restore a form held on another player's device (that player's own sheet keeps what it has).
<!-- SECTION:NOTES:END -->
