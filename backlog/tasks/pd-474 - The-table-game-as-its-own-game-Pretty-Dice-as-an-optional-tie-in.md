---
id: PD-474
title: 'The table game as its own game, Pretty Dice as an optional tie-in'
status: In Progress
assignee: []
created_date: '2026-12-23T22:40:00Z'
labels:
  - v5.1
dependencies: [PD-355]
priority: high
ordinal: 776000
---

## Description

Owner, 2026-12-23: "It's looking more and more like we need to make this its own game with pretty dice as an optional tie-in. For one thing, we don't ever go to the playmat to roll in the auto game."

Where it stands (measured 2026-12-23): the table and the maps are 99 files, about 9,200 lines, and reach the dice app only through `src/table/host.js` plus `characters.js` and `armor.js`; a test enforces that. Of the declared host members five are about dice (`rollAttack`, `throwDice`, `throwAttack`, `dropUndo`, `renderLog`). The rest are characters, rules and storage, which live in the dice app today (`charui.js`, parts of `main.js`). That is the real work.

Approved by the owner 2026-12-23 ("Yes, go ahead and start separation."). In steps that each leave everything working:

1. Its own page in this repository, with its own start screen and without the 3D code. It provides `host()` itself. Same web address, so the bag of characters is shared.
2. Characters, the sheet, rules and storage move from the dice app to a shared part that both pages use.
3. Dice: the game rolls in code and shows the die badge (PD-472). "Roll on the mat" is an option that loads Pretty Dice when somebody wants to throw.
4. Its own name and repository once 1 to 3 are steady; the shared part and `lib/game_table` become libraries.

For the owner: does the character sheet belong to the new game, to Pretty Dice, or to both? A name. Does Pretty Dice 5.1 still ship with the table inside?

Step 1 is designed in `docs/design/own-game-split.md` and built as PD-475.

Mock-up of the new game's screens (approved by the owner 2026-12-23: "Mock up looks good. Let's make that happen."; built as PD-476 and PD-477): https://claude.ai/artifact/EgwJs3dhCE9acehLw99rbc
