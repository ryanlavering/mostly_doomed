# Monster special abilities: what the game plays (2026-12-28)

Owner, 2026-12-28: "Party fought an ochre jelly and it didn't split. Is that supported?" Then: "Add a backlog card. I'd like a general sweep of stat blocks to find out what our gap from handling all monster special abilities lies."

State: the sweep is done on `origin/work` at 91af43e5; the cards are MD-147 (the sweep), MD-148 (wrong numbers, built), MD-149 (Split), MD-150 (area actions, built). `node scripts/monster-gap.mjs --list` counts again. Its verdicts per trait name were set by hand from reading the code and are not reviewed; hits, saves, death bursts and Multiattack are checked against the real code and data.

## The numbers (318 SRD monsters)
| Part of the stat block | Entries | Played | Partly | Missing in a fight | Missing elsewhere | Nothing to do |
|---|---|---|---|---|---|---|
| Traits | 492 | 133 | 11 | 110 | 189 | 49 |
| Multiattack | 142 | 137 | 0 | 5 | 0 | 0 |
| Actions that are not attacks | 213 | 76 | 0 | 88 | 29 | 20 |
| What a hit brings besides damage | 134 | 77 | 0 | 35 | 0 | 22 |
| Reactions | 12 | 2 | 0 | 10 | 0 | 0 |
| Legendary actions (monsters) | 30 | 0 | 0 | 30 | 0 | 0 |
| Trained saves (monsters) | 92 | 92 | 0 | 0 | 0 | 0 |
| Condition immunities (monsters) | 88 | 88 | 0 | 0 | 0 | 0 |

"Played" for a hit can mean in part (a save with damage is rolled, a later effect in the same text is not). 171 of 318 monsters miss nothing that changes a fight, casters counted who cast part of their list; at CR 4 and below, 138 of 206 (162 and 135 before MD-167, 158 and 133 before MD-166, 147 and 123 before MD-163, 141 and 119 before MD-162, 134 and 114 before MD-155, 116 and 105 before MD-150, 96 and 89 before MD-148). "Nothing to do" for an action is the heading Breath Weapons over two breaths counted by themselves.

Played today: attacks, extra damage, resistances, Multiattack, Pack Tactics, Martial Advantage, Charge / Pounce / Trampling Charge, death bursts, thinned swarms, grapples, prone and conditions from a failed save, Split, cone and line breath weapons with recharge, advantage on saves by trait, Legendary Resistance, auras and gazes.

## Wrong numbers, not missing abilities (put right by MD-148; this is what was found)
1. **Trained saves are ignored** for all 92 monsters that have them; over the 315 saves listed they are 4.3 too low on average. Lich Constitution: book +10, game +3. `saveModOf` (src/hooks.js) reads `m.saves`, but the 5e pack has none and `cleanMonster` (src/packs.js) would drop it. The numbers are in src/monster-text.js.
2. **Condition immunities are not in the pack** and I found no check for them where conditions are set (`setCond`, src/table/stance.js). They are in monster-text.js as `unfazed`. Not tried in a running game.
3. **Fliers and swimmers go at walking speed.** 95 of 102 fliers are slower on foot; 17 get 10 ft or less (Bat 5, Giant Eagle 10, Stirge 10). Those with no walking speed (Ghost, Specter, Wraith, Will-o'-Wisp, Air Elemental, Flying Sword, Swarm of Bats) fall back to 30. `monsterInfo` has `speeds`; botrun.js `meOf` and mappane.js `speedOf` use `speed`.
4. **Multiattack missing in the data** for Gibbering Mouther, Mummy, Mummy Lord, Roper, Tyrannosaurus Rex, Vampire, Wereboar, Wererat, Weretiger, Werewolf (some have a form or an odd wording; check each).
5. **No attack in the pack** for Rug of Smothering (Smother), Giant Fly, Frog, Sea Horse, Shrieker: `meOf` gives them a made-up Strike (+3, 1d6).

## Missing families, a suggested order
1. Area actions with a save and Recharge. Built with MD-150 for cones and lines (51 monsters). Left: breaths that only put to sleep, push, slow or weaken; areas round the monster (screeches, spores, Frightful Presence); n/Day.
2. When hurt or at 0 HP: Undead Fortitude, Relentless, Regeneration, Heated Body and the like. Built with MD-155 for 15 monsters (`hardy` in src/rulesets/5e/threat.js). Left: a troll that gets up again at 0 HP, what corrodes weapons, barbed hides, the second edition's own.
3. Save helpers: Magic Resistance, Brave, Dark Devotion, Fey Ancestry, Legendary Resistance and the like. Built with MD-162 (`wards` in src/rulesets/5e/threat.js). A ghast helps its ghouls since MD-192. Left: a rakshasa untouched by lesser spells, a hydra down to its last head.
4. Bonus actions and edges for bots: Nimble Escape, Aggressive, Cunning Action, Blood Frenzy, Sneak Attack, Flyby. Built with MD-163 (`knacks` in src/rulesets/5e/threat.js). Rampage and Reckless with MD-189. The Assassin's Evasion and Assassinate with MD-191. Left: hiding as a bonus action.
5. Start-of-turn auras and gazes: Stench, Fear Aura, Petrifying Gaze, Horrific Appearance, Frightful Presence. Built with MD-166 (`auras` in src/rulesets/5e/threat.js). The balor's Fire Aura with MD-192 (`scorch` in `hardy`). Left: Unnerving Mask, Gibbering, averting one's eyes.
6. Monster spellcasting (12 Spellcasting, 24 Innate). The 17 with a spell that counts in a fight cast it since MD-167 (`spells` in src/rulesets/5e/threat.js, src/table/foecast.js). Cure Wounds and Spiritual Weapon with MD-196 (no stat block has Healing Word). The Shield spell with MD-217 (`shield`: Mage, Lich, Gynosphinx, Couatl). Bless (Acolyte, Couatl) and Shield of Faith (Cult Fanatic, Guardian Naga, Mummy Lord) with MD-231. Sanctuary is left out: a save before every blow would drag. Entangle (Druid, Dryad, Unicorn), Faerie Fire (Drow, Drider) and Sleep (Night Hag, Oni, Spirit Naga, Dust Mephit) with MD-232. Command and the deep gnome's Blindness with MD-233, and Shield stops Magic Missile. The priest's Spirit Guardians with MD-234 (the area moves with it: `r` in GROUND, src/table/mire.js). Left: Ice Storm, walls and the like, Counterspell as a reaction. Divine Eminence was tried and left out (2026-12-30): with +2 to hit the mace and its 3d6 come to about what Sacred Flame does for nothing, and the Spiritual Weapon takes the bonus action first, so no bot would use it.
7. Off-turn: Parry (6) built with MD-181, the attacks among the legendary actions (29 of 30) with MD-182 (`offturn` in src/rulesets/5e/threat.js, src/table/offturn.js). The areas and gazes among them with MD-184: wing attacks (without the flight after them), the lich's Disrupt Life and Frightening Gaze, the mummy lord's Blinding Dust and Blasphemous Word, the solar's two, the kraken's Lightning Storm. Left: the other legendary actions (teleports, moves, spells, Psychic Drain, Chomp, healing); a DM who plays by hand is asked (MD-185); Swallowing (Behir, Remorhaz, Kraken, Purple Worm, Tarrasque, Giant Frog, Giant Toad) with MD-186 (`swallows` in src/rulesets/5e/threat.js, src/table/gullet.js, gutrun.js). Engulfing with MD-187 (Gelatinous Cube, Shambling Mound). Left: the Darkmantle on somebody's head, not being able to breathe in there, Unnerving Mask, Rock Catching, shape changing, invisibility.

## Split (Ochre Jelly, Black Pudding), built with MD-149
Rule: Medium or larger, at least 10 HP, subjected to lightning or slashing: two new ones, one size smaller, each with half the HP rounded down.
- It triggers though the hit does 0 damage: both are immune to slashing and lightning.
- Needs a second token in a free square beside it, its own HP row, and a place in the turn order (suggested: right after the original).
- A log line, and bots that stop using slashing and lightning on it unless they have nothing else.
- Tests: size limit, 10 HP limit, no free square, splitting again.

## Left to do
Review the hand-set verdicts.
