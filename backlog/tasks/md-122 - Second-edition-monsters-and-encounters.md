---
id: MD-122
title: 'Second-edition monsters and encounters (step 3 of MD-76)'
status: Done
assignee: []
created_date: '2026-12-27T01:30:00Z'
labels:
  - rules
dependencies:
  - MD-76
ordinal: 122000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "I'd like to try pathfinder rules if we can." The plan is docs/design/second-edition.md, step 3: about 30 to 45 creatures of levels -1 to 5, and encounters by the second edition's own XP budget.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Source looked at, 2026-12-26: `packs/pf2e/pathfinder-monster-core/*.json` in github.com/foundryvtt/pf2e, commit 25a5cf4244dd54fcbbe295640f5d2a1af546a2d5. Every creature of level 5 or less there is marked `license: ORC`, `Pathfinder Monster Core`. Take numbers only (no descriptions), and creatures with plain names. The repository's own ORC notice has no credit line for Monster Core: it must be copied from the book before this is offered to players.

Fields: `system.details.level.value`, `system.attributes.{ac.value, hp.max, speed.value, hardness, immunities, weaknesses, resistances}`, `system.perception.{mod, senses}`, `system.saves.*.value`, `system.abilities.*.mod`, `system.traits.{size.value, value}`; Strikes are `items[]` with type `melee`: `system.{bonus.value, damageRolls, traits.value, range.increment}`; no `damageRolls` means no damage (a web), and a second roll is extra damage of another type.

What has to change:
- A generator script that writes `src/rulesets/pf2/bestiary.js` in the shape of the pack's records, with `system: 'pf2'`, modifiers and saves as they are.
- `src/packref.js`, `src/hostapi.js`: `monsterPool` and `monsterByName` answer for the table's rule set; Giant Rat and Wolf exist in both.
- `src/hooks.js`: `monsterInfo` works modifiers out from scores; `resistancesOf`/`damageTaken` halve and double, here it is a number less or more; hardness; monster saves have their own bonus (`pd.rollSave`).
- `src/map/scene.js` (budgetOf, xpOf, the group multiplier, pickMonsters, pickBoss) and `src/table/encpane.js:83-112`, `bossNow`: measure by the rule set. XP here depends on the party's level and nobody splits it: `src/rulesets/pf2/reward.js` of its own.
Done, 2026-12-26: 53 creatures; `threat` is a new part every rule set answers; `src/rulesets/monsters.js` gives a table its own monsters, by the guard the table registers with the host (`rules()` in `src/table/hands.js`). The credit line of Monster Core came from two places that agree word for word (2e.aonprd.com/Licenses.aspx is one), so no photo of the book is needed. Step 2's numbers were compared with the same source: all the same. Nothing changes for a table of 5e (golden fights the same). Tests: tests/pf2-monsters.spec.mjs.
<!-- SECTION:NOTES:END -->
