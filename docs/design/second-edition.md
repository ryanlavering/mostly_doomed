# Pathfinder second edition, step by step

Owner, 2026-12-26: "I'd like to try pathfinder rules if we can."

Second edition, the Remaster (Player Core, 2023, and later books). It differs from 5e where the design needs proof (three actions, degrees of success, dying), and its rules text is under the ORC License.

## What we may ship

The ORC License itself was read in full on 2026-12-26 (the final text, 5 pages, from the copy at koboldpress.com/orclicense; the two addresses in the notice could not be opened by a program). What it asks of us:

- **Four statements** (section III), all in NOTICE.md and, from step 4, on the About screen: the ORC notice with its number (TX 9-307-067), the credit of every book used and how we want to be credited, what is reserved, what is designated (nothing).
- **Share alike** (section II.b): the game rules we write on top of theirs are offered to everybody under the same licence, for good. For a product with several unrelated game systems this covers only the part made from theirs (I.c): `src/rulesets/pf2/`. Art, story, names and descriptions stay ours (I.h).
- **No claim of a connection** with the publisher, and no trademarks (I.b, II.d).
- A breach put right within 60 days of finding it restores the licence (V.a).

Still unread: Paizo's separate Compatibility License.

- Allowed: rules, numbers, names of conditions, actions and spells, with the ORC notice and the credit line of each book, word for word.
- Reserved, never to be used: trademarks, proper nouns (characters, deities, places) and names made from them, art, story, trade dress.
- The name "Pathfinder" is a trademark. Saying that the game is compatible with it needs Paizo's separate Compatibility License; until that has been read, screens say "Second edition rules". File names and this plan may name it.
- Anything published before the Remaster is under the older OGL: not used.
- Monster and spell data come from ORC books only, written into our own pack format with the source of each entry noted.

## Steps

1. **The table's rules** (MD-114, done): `src/rulesets/pf2/`, played by bots in a test.
2. **A sheet** (MD-117, done): `pf2/sheet.js` (`SHEETS.pf2`), `pf2/facts.js`, `pf2/gear.js` (20 weapons, 11 armors). Attributes, trained to legendary, Perception, three saves, Class DC, 1000 XP a level; fighter, rogue, cleric, wizard, level 1 to 4; quick create. Marked `draft`: no screen offers it.
3. **Monsters** (MD-122, done): `pf2/bestiary.js` (53 creatures, levels -1 to 5, written by `scripts/packs/pf2-monsters.py`), `pf2/threat.js` (the size of a fight by the party's level), `pf2/reward.js` (XP not split). A table looks up the monsters of its own rules (`src/rulesets/monsters.js`).
4. **New game** (MD-127, done) offers the rules, marked as an early trial; About shows the statements of NOTICE.md (`pf2/notice.js`); the turn screen counts three actions. What the controls say comes from the rules (`turn.SAYS`, `turn.left`), and what the rules lack (Dodge, Help, Hide, Ready, Disengage, a bonus action) is not offered. Random heroes are of all four classes since MD-141.
5. **What a fight still lacked** (MD-131, done): dying 2 after a critical, wounded, Stand and Step as actions, Raise a Shield, Reactive Strike for fighters and the seven creatures that have it in full, conditions with values, area saves with four degrees.
6. **Spells and class features**, healing first. a) Heal (MD-140, done): `pf2/heal.js`, `src/table/mend.js`. b) cantrips and the spells of rank 1 and 2 for clerics and wizards (MD-141): those with a save, those that roll to hit and Force Barrage are done (`pf2/spells.js`, `src/table/castplan.js` for the bots); so are Fear (`conditions.leaves`) and Bless (a +1 within 15 ft of its caster, `auraPlus` in `src/table/boons.js`; it does not grow by sustaining it); random heroes may be wizards. c) Sneak Attack (MD-152, done): 1d6 on every hit against an off-guard foe (`check.sneakDice`, `check.sneaks`); who is flanked is off-guard (`check.flanks`). A foe that has not acted yet is not off-guard to a rogue here.
7. **Resting and treasure**. a) Rests (MD-153, done): `pf2/rest.js`, `src/table/care.js`: an hour in which the best healer trained in Medicine treats everybody's wounds once, and a night with the treating done twice; a night gives back Constitution times level. b) Traders and prices (MD-154, done): `pf2/wares.js` holds a price list of its own (arms, armor, gear and lodging from Player Core, potions and cures from GM Core). Coins and treasure found are worth a fifth of 5e's (`reward.COIN`), which is our own measure. Bots buy, sell and take up better gear by these rules (`gear` in `pf2/facts.js`). Not here: runes, magic items, scrolls of spells these rules lack.

## Known to be simplified in step 7

- An hour's rest fits one treatment for each of up to six patients; a bigger party gets the same. No treating for the whole hour to double it, no higher DC for experts.
- Whoever is trained in Medicine has the tools for it.
- Treatment that goes wrong never takes the last hit point.
- A second night within 24 hours works as well as the first, and comfort does not count.

## Known to be simplified in step 6

- Heal comes from the healing font only (four a day, of the highest rank), not from a cleric's ordinary slots.
- Everybody of a class has the same spells, and any of them goes out of any slot of its rank or higher: nothing is prepared. In return a wizard has no curriculum slot and no drained bonded item.
- Only the damage of a spell counts: no lasting acid (Acid Grip), no stun (Daze), no deafness (Noise Blast), no enfeeblement or weakness on a critical failure.
- Force Barrage sends all its darts at one target. Thunderstrike is left out: a spell on the table has one kind of damage.
- A Heal does not call for a Reactive Strike, and needs no free hand.
- Bots do not use Heal against the undead, and use the three-action one only with no foe within 30 ft.

## Known to be simplified in step 5

- Reactive Strike answers walking only, not a shot, a spell or standing up next to its owner, and a critical hit does not stop the walk. The Giant Scorpion's, which is for its stinger only, is left out.
- The table does not warn that a foe can strike back: only some can, and which is the DM's to know.
- Wounded lasts for the fight; after it, wounds count as treated. A person's own character on another device falls to dying 1 even from a critical hit.
- No Shield Block, so a shield never breaks. Any shield but a buckler gives +2.
- No monster causes a condition yet: they come from the DM. Drained takes no hit points, doomed changes nothing, the blinded and dazzled roll no flat check, and skill checks do not count the values.
- A Step may be the second diagonal in a row and still be 5 ft.

## Known to be simplified in step 4

- Opening a door and taking something take no action.
- A mark by hand ("Use an action for something else") can be set once a turn.

## Known to be simplified in step 1

- A third Stride is not possible, and what is left of a Stride can be walked after a Strike.
- Reach of 10 ft counts a double diagonal as 15 ft, so it does not reach there; the rules make an exception.
- Off-guard and the like are +2 or -2 at most, whatever their number.
- Darkness is still 5e's.

## Known to be simplified in step 2

- No feats, class features, skill increases or background skill; a few spells (above). A rogue is a thief: Dexterity counts for damage too, but there is no sneak attack.
- Levels stop at 4: at 5 attributes and weapon training change.
- Only the cleric starts with a shield. Reloading takes no action. Dice that grow in two hands, volley, sweep, forceful and the like are left out.
- The ranks and numbers were compared with the records of github.com/foundryvtt/pf2e on 2026-12-26: all the same.
- Who sees in the dark is still 5e's list.

## Known to be simplified in step 3

- Monsters have their Strikes and nothing else: no grabs, poisons, webs or auras, and of the reactions only Reactive Strike. A Strike without damage (a web) is left out, and reloading takes no action.
- A shot goes two range increments, the second at -2. Traits of a Strike (agile, deadly, sweep) are not counted.
- Hardness comes off each kind of damage in a hit, not once off the sum. The part of a hit that is precise or critical is not told apart.
