# Rule sets

Owner, 2026-12-23: "Eventually we'll allow different rule sets, like Pathfinder or our own rule set, so make sure design is generic about that point."

D&D 5e stays the only rule set for now. The design must not make a second one a rewrite.

## The idea

A **rule set** is one object with an id (`5e`, later `pf2`, `doomed`). The game asks it; the game does not know the answers. A character has a rule set (`c.system`, exists). A table has one too (`g.rules`, new; missing means `5e`), chosen at New game and fixed for that game. Only characters of the same rule set can join.

## Where it stands (2026-12-25)

- Characters: mostly there. `SHEETS[system]` in `src/characters.js` supplies abilities, skills, saves, XP table, classes. But `charui.js` asks "is it 5e?" in 24 places.
- The table: `check`, `turn` and `down` are the rule set's (MD-15, first round). `rulesetOfTable(g)` (`src/rulesets/table.js`, also exported by `index.js`) gives the parts for `g.rules`; `src/rulesets/5e/check.js`, `turn.js` and `down.js` are pure and import nothing. `toy` borrows 5e's until step 3. Rules this version does not know: the ops those parts decide (`RULE_OPS` in `src/table/pd-game.js`) change nothing and no bot plays.
- Still written into `src/table`: conditions (speed, stand up, who is helpless, advantage and disadvantage in `stance.js`; `conds.js`), rests, concentration, XP, passive perception, monsters, spells, class features, the bots' choices.

### What the first round left in the table's code

- **Words.** The sentences of the event list and the palette ("death save", "dodges", "readies") are still in the reducers and screens. The rule set gives the hand-change reasons, the Dash and Disengage words and the tally; the rest needs the events to be words the rule set supplies.
- **The turn's shape.** `acts.action`, `acts.bonus`, `use.dash` and `use.dis` are state that screens, `palette.js`, spells, class features, feats, bodies and ideas read by name. Three actions need another shape there, not only another `turn.js`. The toy rule set (step 3) will show how far that goes.
- **The death state.** `g.dying` is `{s, f, st, due}`, and `over.js`, `flight.js`, `rest.js`, `now.js` and the captives read `s`, `f` and `st`. A "dying 1 to 4" needs those to ask the rule set.
- **Checks.** A check has two outcomes (`meets`, `hits`, `takes` with a saved flag). Four degrees of success need the cards to carry a degree instead of `saved` and `hit`.
- **Not moved because they belong to conditions or later parts:** the half speed to stand up, exhaustion, grapple and Hide totals against a DC, Strength and Dexterity saves failing while helpless (`failsSave`; `autoFails` itself is in `check.js`), two-weapon and monk bonus attacks (`attack.js`), "one spell with a slot" (`spells.js`), the concentration DC, the bots' Dash distance (`fleebot.js`, `bots.js`), and the sheet's own death save (`src/characters.js`).

**Next round:** `conditions` (`conds.js` and the condition half of `stance.js`), then `distance` (`src/map/path.js`, `range.js`), then `rest` and `reward`. After that step 3, the made-up rule set playing a whole fight.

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
3. Prove it with a tiny made-up rule set (three actions, no AC, no death saves) that a test plays a whole fight with. It shows what is still fixed long before Pathfinder does.
4. Then a real second one. Before Pathfinder: check which of its texts and monsters its licence lets us ship.
