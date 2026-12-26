# Rule sets

Owner, 2026-12-23: "Eventually we'll allow different rule sets, like Pathfinder or our own rule set, so make sure design is generic about that point."

D&D 5e stays the only rule set for now. The design must not make a second one a rewrite.

## The idea

A **rule set** is one object with an id (`5e`, later `pf2`, `doomed`). The game asks it; the game does not know the answers. A character has a rule set (`c.system`, exists). A table has one too (`g.rules`, new; missing means `5e`), chosen at New game and fixed for that game. Only characters of the same rule set can join.

## Where it stands (2026-12-25)

- Characters: mostly there. `SHEETS[system]` in `src/characters.js` supplies abilities, skills, saves, XP table, classes. But `charui.js` asks "is it 5e?" in 24 places.
- The table: `check`, `turn`, `down`, `conditions`, `distance`, `rest` and `reward` are the rule set's (MD-15, two rounds). `rulesetOfTable(g)` (`src/rulesets/table.js`, also exported by `index.js`) gives the parts for `g.rules`; `src/rulesets/5e/<part>.js` are pure and import nothing. The ?debug `toy` has its own `check`, `turn`, `down`, `conditions` and `distance` (`src/rulesets/toy/`, step 3) and borrows `rest` and `reward`. Rules this version does not know: the ops those parts decide (`RULE_OPS` in `src/table/pd-game.js`) change nothing, no XP is offered, an inn takes no money and no bot plays.
- Still written into `src/table`: concentration, passive perception, monsters, spells, class features, the bots' choices, and what the second round left (below).

### Step 3: what the toy showed

`toy`: three actions a turn (the first move of a turn costs one, "Hurry" is a second move), no bonus action, reaction or dodge; no armor class (an attack's d20 and bonus hit on 10 or more, no criticals, cover does not count); at 0 HP a creature is out (`g.dying` says `stable`, nothing is rolled); dazed, held and shaken; a diagonal is two squares. `tests/toy-rules.spec.mjs` plays a fight won and one lost over the reducer with the table's bot loop.

What the table now asks, where it assumed 5e: `turn.take` / `giveBack` (spending; a toy entry is `{action, bonus, used}`, `action` and `bonus` true when all three are gone, so "is an action left?" needs no new question), `turn.moveSpends`, `check.crits` and `check.armour`, `down.fallWords`; a blow that does nothing to the fallen sends nothing; a bot skips a move the turn does not have; `gap`, `clear`, `whyNot`, `hampered`, `coverOf`, `findPath`, `pathCost` and the flight from a fight are given the table's distance (`distOf(g)` in `range.js`; rules not known here are still measured 5e's way). The saved table and the protocol are as before for 5e.

### Still 5e only

Found by the toy or by reading for it; none of it stops a toy fight.

- **The turn elsewhere.** A spell, a class feature, a feat, searching a body, freeing a captive, stabilising, picking a lock and an idea's check still set `action: true` or `bonus: true` themselves: in the toy each would use up the whole turn (`spells.js`, `powers.js`, `feats.js`, `bodies.js`, `npc.js`, `pd-game.js` `g/dreq`, `tries.js`, `stance.js` escape).
- **The turn on screens.** "Use action", "Use bonus action", "Action (used)", "one action left" (`nowpane.js`, `now.js`, `encpane.js`, `palette.js`, `triespane.js`): no screen shows three actions, or that a move costs one. The palette offers Dodge, Disengage, Help, Hide and Ready, which the toy refuses.
- **At 0 HP on screens and around them.** Death-save marks and words (`partyrow.js`, `tablepane.js`, `nowpane.js`, `over.js`); the toy's fallen read "stable". Captives and allies at 0 HP have 5e's saves and words (`npc.js`, `DS`). The flee vote counts the uncarried as dead (`flight.js`).
- **The sheet's side.** The damage roll after a natural 20 doubles itself, and the sheet's own HP rules (concentration, Relentless Endurance, its death save) run whatever the table's rules are (`src/characters.js`). The toy sheet has no attacks: a toy character at a real table swings the improvised one, with 5e's bonus from its level (`botrun.js` `meOf`).
- **Conditions.** Screens list 5e's names (`TABLE_CONDS` in the fight list and the map's colours); opportunity attacks have their own list (`map/oa.js`); a check is rolled with disadvantage when poisoned or exhausted (`exam.js`); flanking, monster tactics, what spells leave behind and the escape from a grapple are in `stance.js` and `conds.js`.
- **Distance.** Adjacent for looting, doors, looks and opportunity attacks is a king's move everywhere (`pd-game.js`, `map/oa.js`, `npc.js`); the 5 ft square, area shapes, the straight run of a charge, a monster lurking (`map/lurk.js`) and the way to the next place (`onward.js`) count 5e's way.
- **Words.** The sentences of the event list and the palette are in the reducers and screens ("saves", "dodges", "Armour", "stabilised").
- **Checks.** Two outcomes only (`meets`, `hits`, `takes` with a saved flag); four degrees of success need the cards to carry a degree.
- **The rest of the game.** Concentration, passive Perception, monsters (stat blocks, attack riders, resistances, XP), spells, class features, the bots' choices (`bots.js` plans one attack and 5e's bonus actions), grapple and Hide totals against a DC, "one spell with a slot". A short and a long rest, a night at an inn, XP and level-up are the toy's too, borrowed.
- **New game.** No screen makes a toy table (`ruleSets()` leaves it out): it is a test's and `?debug`'s only.

The safety net for every round: `tests/rules-golden.spec.mjs` plays five seeded fights and every rule op and compares a hash of every state with `tests/fixtures/rules-golden.json` (`GOLD=1` writes it anew, only for a change of behaviour that is meant).

## What a rule set answers

| Part | 5e | Why it cannot be fixed in the game (Pathfinder 2e) |
|---|---|---|
| `sheet` | six abilities, skills, classes | other proficiency, ancestries |
| `facts(c)` | AC, Speed, Initiative, Passive Perception | Class DC, three saves, Perception |
| `turn` | action, bonus action, movement, reaction | three actions, reaction; moving costs an action |
| `check(roll, target)` | hit or miss, natural 20 | four degrees of success, 10 over is a critical |
| `down` | death saves, three and three | dying 1 to 4, wounded |
| `conditions` | list and effects | other list, with values (frightened 2) |
| `rest` | short, long | ten minutes, a night |
| `reward` | XP by level table | 1000 XP a level |
| `distance` | each diagonal 5 ft | every second diagonal 10 ft |
| `monsters`, `spells`, `items` | SRD 5.1 pack | its own pack |
| `bot(options)` | scores for 5e actions | its own |

What stays in the game, whatever the rules: maps, scenes, sight and hiding on the map, turn order as a list, log, undo, votes, the DM's Allow / Wait / Deny, networking, who plays whom, New game and the party.

## Rules for new code, from now on

1. New screens draw what the rule set gives them (labels, values, order). They never list AC, Speed or "bonus action" themselves.
2. No new `system === '5e'` outside the rule set's own files. A test counts the present ones per file: the number may fall, not rise.
3. No "D&D" or "5e" in the screens' text, except the rule set's own name and the licence notice.
4. Saved characters and tables always say which rule set they are in. One this version does not know is shown and kept, never changed or dropped.
5. House rules belong to a rule set.

## Steps

1. Now, with the first settling: the rules above, `facts(c)` for cards, `g.rules`, the counting test.
2. Move the table's 5e into `src/rulesets/5e/`, one part of the list at a time, starting with `check`, `turn` and `down`. Behaviour and seeded rolls stay the same.
3. Done (2026-12-25). Prove it with a tiny made-up rule set (three actions, no AC, no death saves) that a test plays a whole fight with. It shows what is still fixed long before Pathfinder does.
4. Begun (2026-12-26): Pathfinder second edition, `docs/design/second-edition.md`. Before Pathfinder: check which of its texts and monsters its licence lets us ship.
