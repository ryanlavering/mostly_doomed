---
id: MD-167
title: Monsters that cast spells
status: Done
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- 17 monsters cast: Acolyte, Cult Fanatic, Priest, Druid, Green Hag, Night Hag, Oni, Mage, Archmage, the two nagas, Androsphinx, Mummy Lord, Djinni, Planetar, Pit Fiend, Lich. The table is `spells` in src/rulesets/5e/threat.js; a test compares its numbers, slots and names with the stat blocks.
- A spell is weighed against the blows (castplan.js `bestSpell`) and is no part of a Multiattack. An area is never laid over one of its own or over somebody dying.
- The lowest slot that will do is used, with more dice from a higher one. Slots do not come back. They are kept on the DM's tracker row, never sent to players.
- Hold Person is one at a time: hurt, the caster makes a Constitution save; fallen or helpless, it lets go.
- Simplified: Flame Strike is all fire. Not built: the spells listed under 6 in docs/design/monster-abilities.md, and a button for a DM who plays the monsters by hand.
- `magical` in wards.js was left alone: monsters never cast at monsters, and no hero has advantage against magic at this table yet.

Tests: tests/table-foecast.spec.mjs.
<!-- SECTION:NOTES:END -->
