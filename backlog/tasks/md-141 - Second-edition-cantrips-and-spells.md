---
id: MD-141
title: 'Second edition: cantrips and spells of rank 1 and 2'
status: Done
assignee: []
created_date: '2026-12-28T07:50:00Z'
labels:
  - rules
dependencies: []
priority: high
ordinal: 141000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 6b of docs/design/second-edition.md, for the cleric and the wizard, people and bots. Then random heroes may be wizards. The first of the four pieces is built (see the end); what follows is the plan.

**How.** `SHEETS.pf2.spells(ch)` gives entries in the shape `spellsOf` (src/spellcast.js) already gives, plus `acts`; `src/spellcast.js` asks the sheet first. `slotMax` (src/characters.js) asks the sheet too, so slots, a night's rest and the pips work as they are. `pd.castNow` spends through `ops().castSpell` (castFromList needs a pack record, which these spells do not have). `g/cast` takes `acts` and pays with `payActs`; without it nothing changes, so the 5e golden hashes stay. The kinds `save`, `sure` and `area` go through g/tpl with `half: true`: castrun.js knows the four degrees. Two targets (Electric Arc) = one template each with the same damage. A wizard has no spell list to pick from yet: everybody of a class has the same spells.

**Slots.** Rank 1: 2, 3, 3, 3 at levels 1 to 4; rank 2: 0, 0, 2, 3. Any spell from any slot (simpler than preparing each one); in return no curriculum slot and no drained bonded item.

**Numbers**, compared with the records of github.com/foundryvtt/pf2e on 2026-12-27, all Player Core, ORC. Two actions unless said; saves are basic; a cantrip is of the highest rank.

- Wizard, cantrips: Electric Arc (30 ft, 1 or 2 creatures, 2d4 electricity, Reflex, +1d4 a rank), Frostbite (60 ft, 2d4 cold, Fortitude, +1d4), Telekinetic Projectile (30 ft, attack roll, 2d6, +1d6).
- Wizard, rank 1: Force Barrage (1 to 3 actions, 120 ft, 1d4+1 force each, never misses), Breathe Fire (15 ft cone, 2d6 fire, Reflex, +2d6), Thunderstrike (120 ft, 1d12 electricity and 1d4 sonic, Reflex, the same again a rank).
- Wizard, rank 2: Acid Grip (120 ft, 2d8 acid, Reflex; its lasting acid is left out).
- Cleric, cantrips: Divine Lance (60 ft, attack roll, 2d4 spirit, +1d4), Vitality Lash (30 ft, undead only, 2d6 vitality, Fortitude, +1d6), Daze (60 ft, 1d6 mental, Will, +1d6 every two ranks).
- Cleric, rank 1: Bless (15 ft around, +1 to attack rolls), Fear (30 ft, Will: frightened 1 on a success, 2, 3). Rank 2: Noise Blast (30 ft, 10 ft burst, 2d10 sonic, Fortitude, +1d10).

**In this order, each landed by itself.** 1) The way through the sheet, slots, `acts`, and the spells with a save, with the bots' choice of them. 2) Attack rolls: `g/strike` for two actions, counting for the multiple attack penalty. 3) Bless and Fear. 4) Random wizards (`notRolled`), trial text, guide, a long game.
**Piece 1, built.** `src/rulesets/pf2/spells.js` (slots, Electric Arc, Frostbite, Breathe Fire, Force Barrage, Acid Grip, Daze, Vitality Lash, Noise Blast), `acts` in g/cast, a choice of actions and of two targets in the cast form, `src/table/castplan.js` (what a bot casts), slots and spell names on the sheet. Thunderstrike waits: a template has one damage type. Tests: tests/pf2-spells.spec.mjs.

**Piece 2, built.** Telekinetic Projectile and Divine Lance are rows of the sheet beside the weapons (`spellRows`, `cast` on the row), so attack, critical, damage and log are the ones every Strike uses; `acts: 2` in g/eact, and they count for the multiple attack penalty.

**Piece 3, built.** Fear for both classes: what it leaves follows the degree of the save (`conditions.leaves` of the rules; fleeing lasts the creature's own turn). Bless for clerics: a +1 to attack rolls for whoever stands within 15 ft of the caster when they attack (`auraPlus`), for the fight; making the area larger by sustaining it is left out. Bots: Bless in the first three rounds with two friends near, Fear on a fresh foe with 20 hit points or more.

**Piece 4, built.** Random heroes may be wizards: four of them are one of each class (`classesFor` gives a class these rules lack one of the same role). Long games on 2026-12-28, three parties with a wizard and a cleric at top speed for seven minutes: 38 places and 28 fights won by one party, the other two wiped out; every spell but Daze, Breathe Fire and Acid Grip was seen cast; no stall, no page error.
<!-- SECTION:DESCRIPTION:END -->
