# Settling the game: party, new game, character cards, own repository

Owner, 2026-12-23, after trying the split on a phone: "Split looks okay for starters, but a lot of functionality needs settling. I was confused how to edit my party and how to start a new game. Character cards are weak here compared to what we left. Let's work on a different branch than e2e for this (new repository, most like)." Working title: "Mostly Doomed".

Picture of the state before: `before-2026-12-23.png` (top: our list, Pretty Dice's list, our sheet, Pretty Dice's sheet; bottom: scene, scene filled, table, menu).

Rules that hold for every lane: phone first (390 and 320 px, no sideways scroll), touch targets 44 px or more on new screens, text 14 px or more, function first and detail a tap away, always a visible way back, plain words. No browser `confirm()`. Nothing hidden (monster places, HP, AC, secrets) reaches players. A game op refused must be handled. Bugs found get a regression test.

Rule sets (owner, same evening): the game will have others than 5e later. `rule-sets.md`, "Rules for new code" and step 1, hold for every lane.

## Lane A: the repository (branch lane/repo)

- `index.html` becomes the game (today's `play.html`). The dice app goes: `src/main.js`, 3D code, story and dice games, sounds, packs and tools only it uses, its docs, its specs. Keep every file the import graph of `src/game/boot.js` reaches, `lib/game_table`, and what the kept tests and scripts need. Kept source files do not move.
- Kept specs open the game page, not the dice app. A spec that only proves dice-app behaviour goes; a spec that proves table, map, character or rules behaviour stays and is ported. List every deleted spec that touched characters, rules or the table, with the reason, in `docs/specs-dropped.md`.
- Own saved data: `BAG_KEY` and the other `prettydice.*` / `pd.*` storage names get own names, so an older Pretty Dice on the same address cannot damage these characters. `src/game/bring.js` finds characters in Pretty Dice's storage on this address (plain and `pd@<version>:` names), read only: `found()` returns `[{id, name, species, cls, level, from}]` without those already here, `bring(ids)` copies them in. Never writes to Pretty Dice's data. This replaces "one bag for both games".
- CI (sharded as now), a Pages workflow for this repository alone, README, CLAUDE.md (short, true for this repository), package name, own test lock kept machine-wide with Pretty Dice's (`/tmp/pretty-dice-tests.lock`).

## Lane B: new game and party (branch lane/flow)

**Start screen**, in this order: Continue (when there is a game: place, round, party names) · **New game** · Join a game · Characters.

**New game** is three steps, each a full screen with its step named and a Back that loses nothing:

1. *Who plays?* Just me (bots play whoever you do not) or With friends (name, invite).
2. *Party*: the party screen below. First button when empty: "Fill with random heroes". Next: "Set the scene". If the last game had a party, it is offered: "Same party as last time".
3. *Scene*: today's screen. The party line there has a clear "Edit party".

If a game is going, New game says so on our own screen: "This ends <place>. Your characters are kept." with "Keep playing" and "End it and start new". Temporary survivors are offered for keeping first.

**The party screen** is one screen, the same everywhere: from New game, from the scene, from the table's menu, and from the start screen's Continue card. Four slots or more: each member a character card (lane C) with who plays it (you / bot), "Swap", "Remove", and a tap for the sheet. Below: "Add from my characters", "Random hero", "Make one". In a fight, what cannot be changed is shown disabled with the reason, not left out.

**At the table**: the party row ends in an "Edit" cell whenever changing is allowed, not only in setup. The menu starts with Party, New scene (same party, another place) and New game.

## Lane C: character cards and the sheet (branch lane/cards)

`src/game/charcard.js` exports `charCard(c, { size: 'full'|'small', packRef, tags: [string], actions: [{label, primary, disabled, why, onclick}], open() })` and returns an element. `c` is a bag character. `publicCard(card, opts)` makes the same look from a table's public card, showing only what that holds.

- *full*: picture (class sign on the character's colour), name, "Level 3 Halfling Cleric"; HP as a bar with numbers; AC, Speed, Initiative, Passive Perception; best attack ("Mace +3, 1d6+1"); spell slots as pips; conditions; XP to the next level; tags such as "Level up", "In the party", "2 choices to make". Nothing that is empty takes room.
- *small*: one line and a bar, for lists longer than four and for swapping.
- Used by My characters, the party screen, and the member's card at the table (tap a party cell), which also keeps its present controls.
- **The sheet**: one HP, not two. Order: name and level, HP (tap for damage and heal), AC / Speed / Initiative / XP, conditions, then the tabs, sticky, within the first 60% of a 390x780 screen. Attacks, abilities and uses are in the Sheet tab under them. Everything Pretty Dice's sheet can do must still be reachable; check it item by item and list it in the report.

## Meeting points

- Lane B uses lane C's `charCard` by the signature above. Until they are merged, lane B keeps its own plain stand-in at that path; at the merge lane C's file wins.
- Only lane A touches `tests/helpers`, `package.json`, `.github`, `scripts`, html pages. Only lane B touches `start.js`, `scenelook.js`, `home.js`, `tablepane.js`. Only lane C touches `charui.js`, `charlist.js`, `sheethead.js`, `memberCard` in `partyrow.js`. `look.css`: B and C add their own new css files instead.
