---
id: MD-196
title: 'Monsters heal each other and send out a Spiritual Weapon'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 196000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Priests, acolytes and their like only cast spells that hurt (MD-167).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cure Wounds (acolyte, priest, guardian naga, couatl): a friend, or itself, at about a third of its hit points or less, when the healer gets there this turn; not for undead and constructs, and it does not bring back the fallen. Players see how much only when the house rule on a monster's healing says so.
Spiritual Weapon (priest, cult fanatic, mummy lord): cast with the bonus action, it strikes at once and again each turn for ten rounds, flying 20 feet. The turn it is cast leaves a cantrip or weapon blows for the action. Where it is stays on the DM's device (`blade` on the tracker row); it is not drawn on the map.
`spells` in src/rulesets/5e/threat.js, src/table/foecast.js, the steps `blade` and `foecast` in bots.js and botrun.js. The SRD druid has no healing spell and no stat block has Healing Word. Test: `tests/table-foemend.spec.mjs`.
<!-- SECTION:NOTES:END -->
