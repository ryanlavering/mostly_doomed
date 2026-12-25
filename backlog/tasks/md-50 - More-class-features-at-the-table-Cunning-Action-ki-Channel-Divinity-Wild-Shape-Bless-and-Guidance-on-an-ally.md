---
id: MD-50
title: >-
  More class features at the table: Cunning Action, ki, Channel Divinity, Wild
  Shape, Bless and Guidance on an ally
status: Done
assignee: []
created_date: '2026-12-24T23:18:00Z'
updated_date: '2026-12-25T05:37:00Z'
labels:
  - rules
dependencies: []
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After MD-28 (g/power, src/rulesets/5e/powers.js). Cunning Action: Dash, Disengage or Hide as a bonus action. Ki: Flurry of Blows, Patient Defense, Step of the Wind. Channel Divinity: Turn Undead, Preserve Life. Bless, Bane and Guidance cast at the table should reach the target's rolls (today only a switch on the sheet). A rage should also end early when a turn passes without attacking or being hurt. Inspiration on ability checks.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-24, first part: Cunning Action (Dash, Disengage, Hide), Step of the Wind and Patient Defense for the bonus action; a monk's second strike with the fist; bots strike twice with two light weapons or as a monk. Still open: Flurry of Blows, Channel Divinity, Wild Shape, Bless/Bane/Guidance reaching the target's rolls, a rage that ends early, inspiration on checks, bots using Cunning Action and ki.

2026-12-24, second part: Bless, Bane, Guidance on the target's rolls (src/table/boons.js, tests/table-boons.spec.mjs); a rage ends after a turn without an attack or a wound; Flurry of Blows, Turn Undead with Destroy Undead, Preserve Life (src/table/channel.js, tests/table-channel.spec.mjs); bots bless, flurry, turn, share healing, dash and slip away with the bonus action, rage only on a turn with an attack. The rest is its own card.
<!-- SECTION:NOTES:END -->
