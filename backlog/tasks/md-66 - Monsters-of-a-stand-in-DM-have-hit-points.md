---
id: MD-66
title: Monsters of a stand-in DM have hit points and AC
status: Needs Review
assignee: []
created_date: '2026-12-25T13:20:00Z'
updated_date: '2026-12-25T12:25:00Z'
labels:
  - dm
dependencies: []
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Whoever stands in for the DM (MD-18) gets the monsters in sight without hit points or AC, so damage is counted by hand and a fight is hard to finish. Fill them on the stand-in's own device from the rule book by the monster's name, and from the health everybody sees (half of the maximum when bloodied, and so on). Nothing the DM kept to themself is sent. When the DM comes back, their own numbers count, less the damage done since.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built on branch md-66. The stand-in's device fills AC and max HP from its monster records by name (unknown: AC 12, 20 HP) and current HP from the public health band (top of the band). Its damage goes home inside the private 'standback' whisper and is applied once to the DM's own numbers. Tests: tests/table-standin.spec.mjs - '@quick a stand-in fills monsters...', '@quick coming back, the DM keeps their own numbers...', 'two phones: the DM drops out...', 'two phones: under a stand-in a bot and the autopilot finish the fight...', 'two phones: the DM returns when the party is on another map'. Design: docs/design/dm-drops-out.md.
<!-- SECTION:NOTES:END -->
