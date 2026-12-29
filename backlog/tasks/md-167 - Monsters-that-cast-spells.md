---
id: MD-167
title: Monsters that cast spells
status: To Do
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 167000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sixth family of docs/design/monster-abilities.md: 12 monsters with Spellcasting, 24 with Innate Spellcasting. Today a mage only stabs with a dagger. Start with the spells that decide a fight, at the low levels where parties meet them: Acolyte, Cult Fanatic, Priest, Druid, Green Hag, then Mage and the nagas.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Nothing is built. What is there to build on, read from the code but not tried:
- The spell lists, DCs, attack bonuses and slots are only words, in the traits of src/monster-text.js.
- Spell attacks (fire bolt, ray of frost, produce flame, guiding bolt, inflict wounds): could be entries of `attacks` in `meOf` (src/table/botrun.js), kept out of Multiattack.
- One target and a save (sacred flame, vicious mockery, hold person): a `g/tpl` with `on`, as the save against a bite (`riderCard`, botrun.js).
- Areas (thunderwave, lightning bolt, cone of cold from one's own square): `areas`, as a breath weapon (src/table/breath.js, `bestArea` in castplan.js). Fireball and flame strike need a centre at a distance: `bestCast` does that for heroes of the second edition.
- What is spent (slots, n a day) belongs on the tracker row on the DM's device, as `used` does for breath weapons; players must not see what is left.
- Hold person needs concentration for monsters: not looked at yet (src/table/conc.js).
- Hero side: a spell counts as magic for saves with advantage; a breath does not (src/table/wards.js `magical` treats everything a monster does as no spell).
<!-- SECTION:PLAN:END -->
