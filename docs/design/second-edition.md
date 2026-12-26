# Pathfinder second edition, step by step

Owner, 2026-12-26: "I'd like to try pathfinder rules if we can."

Second edition, the Remaster (Player Core, 2023, and later books). It differs from 5e where the design needs proof (three actions, degrees of success, dying), and its rules text is under the ORC License.

## What we may ship

Read on 2026-12-26 from the Player Core credits on roll20.net. Paizo's own licence pages could not be opened by a program, so **read them by hand before anything is offered to players**.

- Allowed: rules, numbers, names of conditions, actions and spells, with the ORC notice and the credit line of each book, word for word.
- Reserved, never to be used: trademarks, proper nouns (characters, deities, places) and names made from them, art, story, trade dress.
- The name "Pathfinder" is a trademark. Saying that the game is compatible with it needs Paizo's separate Compatibility License; until that has been read, screens say "Second edition rules". File names and this plan may name it.
- Anything published before the Remaster is under the older OGL: not used.
- Monster and spell data come from ORC books only, written into our own pack format with the source of each entry noted.

## Steps

1. **The table's rules** (MD-114, done): `src/rulesets/pf2/`, played by bots in a test.
2. **A sheet**: `SHEETS.pf2` in `src/characters.js` with attribute modifiers, trained to legendary, Perception, three saves, Class DC, 1000 XP a level; `pf2/facts.js`. Four classes to start with: fighter, rogue, cleric, wizard, level 1 to 3. Quick create and random names as in 5e.
3. **Monsters and gear**: a pack of about 30 creatures of levels -1 to 5 and the common weapons and armor; encounters built from the XP budget by party level.
4. **New game** offers the rules; the turn screen shows three actions instead of "Action" and "Bonus action". This is the first version the owner can play in Full auto.
5. **What a fight still lacks**: wounded, dying 2 after a critical, Stand and Step as actions, Raise a Shield, Reactive Strike for those who have it, conditions with values, area saves with four degrees.
6. **Spells and class features**, healing first.
7. **Resting and treasure**: ten-minute rests with Treat Wounds, a night, prices.

## Known to be simplified in step 1

- A third Stride is not possible, and what is left of a Stride can be walked after a Strike.
- Reach of 10 ft counts a double diagonal as 15 ft, so it does not reach there; the rules make an exception.
- Off-guard and the like are +2 or -2 at most, whatever their number.
- Resting, XP and darkness are still 5e's.
