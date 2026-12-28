# Monster special abilities: what the game plays (draft, 2026-12-28)

Owner, 2026-12-28: "Party fought an ochre jelly and it didn't split. Is that supported?" Then: "Add a backlog card. I'd like a general sweep of stat blocks to find out what our gap from handling all monster special abilities lies."

State: the sweep is done on `origin/work` at 91af43e5; nothing is built and no card is filed yet. `node scripts/monster-gap.mjs --list` counts again. Its verdicts per trait name were set by hand from reading the code and are not reviewed; hits, saves, death bursts and Multiattack are checked against the real code and data.

## The numbers (318 SRD monsters)
| Part of the stat block | Entries | Played | Partly | Missing in a fight | Missing elsewhere | Nothing to do |
|---|---|---|---|---|---|---|
| Traits | 492 | 46 | 6 | 202 | 189 | 49 |
| Multiattack | 142 | 132 | 0 | 10 | 0 | 0 |
| Actions that are not attacks | 214 | 0 | 0 | 185 | 29 | 0 |
| What a hit brings besides damage | 133 | 76 | 0 | 35 | 0 | 22 |
| Reactions | 12 | 0 | 0 | 12 | 0 | 0 |
| Legendary actions (monsters) | 30 | 0 | 0 | 30 | 0 | 0 |
| Trained saves (monsters) | 92 | 0 | 0 | 92 | 0 | 0 |
| Condition immunities (monsters) | 88 | 0 | 0 | 88 | 0 | 0 |

"Played" for a hit can mean in part (a save with damage is rolled, a later effect in the same text is not). 96 of 318 monsters miss nothing that changes a fight; at CR 4 and below, 89 of 206.

Played today: attacks, extra damage, resistances, Multiattack, Pack Tactics, Martial Advantage, Charge / Pounce / Trampling Charge, death bursts, thinned swarms, grapples, prone and conditions from a failed save.

## Wrong numbers, not missing abilities: fix first
1. **Trained saves are ignored** for all 92 monsters that have them; over the 315 saves listed they are 4.3 too low on average. Lich Constitution: book +10, game +3. `saveModOf` (src/hooks.js) reads `m.saves`, but the 5e pack has none and `cleanMonster` (src/packs.js) would drop it. The numbers are in src/monster-text.js.
2. **Condition immunities are not in the pack** and I found no check for them where conditions are set (`setCond`, src/table/stance.js). They are in monster-text.js as `unfazed`. Not tried in a running game.
3. **Fliers and swimmers go at walking speed.** 95 of 102 fliers are slower on foot; 17 get 10 ft or less (Bat 5, Giant Eagle 10, Stirge 10). Those with no walking speed (Ghost, Specter, Wraith, Will-o'-Wisp, Air Elemental, Flying Sword, Swarm of Bats) fall back to 30. `monsterInfo` has `speeds`; botrun.js `meOf` and mappane.js `speedOf` use `speed`.
4. **Multiattack missing in the data** for Gibbering Mouther, Mummy, Mummy Lord, Roper, Tyrannosaurus Rex, Vampire, Wereboar, Wererat, Weretiger, Werewolf (some have a form or an odd wording; check each).
5. **No attack in the pack** for Rug of Smothering (Smother), Giant Fly, Frog, Sea Horse, Shrieker: `meOf` gives them a made-up Strike (+3, 1d6).

## Missing families, a suggested order
1. Area actions with a save and Recharge: breath weapons, mephits, screeches, spores. One mechanism, the most monsters.
2. When hurt or at 0 HP: Split, Undead Fortitude, Relentless, Regeneration, Heated Body. Small, and seen at low levels.
3. Save helpers: Magic Resistance (24), Brave, Dark Devotion, Fey Ancestry, Legendary Resistance (23).
4. Bonus actions and edges for bots: Nimble Escape, Aggressive, Cunning Action, Rampage, Reckless, Blood Frenzy, Sneak Attack, Flyby.
5. Start-of-turn auras and gazes: Stench, Fire Aura, Petrifying Gaze, Frightful Presence (21).
6. Monster spellcasting (12 Spellcasting, 24 Innate).
7. Legendary actions (30), Parry (6), swallow and engulf, shape changing, invisibility.

## Split (Ochre Jelly, Black Pudding)
Rule: Medium or larger, at least 10 HP, subjected to lightning or slashing: two new ones, one size smaller, each with half the HP rounded down.
- It triggers though the hit does 0 damage: both are immune to slashing and lightning.
- Needs a second token in a free square beside it, its own HP row, and a place in the turn order (suggested: right after the original).
- A log line, and bots that stop using slashing and lightning on it unless they have nothing else.
- Tests: size limit, 10 HP limit, no free square, splitting again.

## Left to do
File the cards (Split; the sweep; the five wrong numbers), have the owner choose the order, review the hand-set verdicts, and update the guide's "What the game leaves to you", which names only Undead Fortitude.
