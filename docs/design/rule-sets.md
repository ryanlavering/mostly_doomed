# Rule sets

Owner, 2026-12-23: "Eventually we'll allow different rule sets, like Pathfinder or our own rule set, so make sure design is generic about that point."

D&D 5e stays the only rule set for now. The design must not make a second one a rewrite.

## The idea

A **rule set** is one object with an id (`5e`, later `pf2`, `doomed`). The game asks it; the game does not know the answers. A character has a rule set (`c.system`, exists). A table has one too (`g.rules`, new; missing means `5e`), chosen at New game and fixed for that game. Only characters of the same rule set can join.

## Where it stands (2026-12-23)

- Characters: mostly there. `SHEETS[system]` in `src/characters.js` supplies abilities, skills, saves, XP table, classes. But `charui.js` asks "is it 5e?" in 24 places.
- The table: 5e is written into the code: turns (action, bonus action, movement, reaction), attack against AC, critical hits, death saves, conditions, rests, concentration, XP, passive perception, monsters.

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
