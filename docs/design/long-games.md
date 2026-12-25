# Long games (MD-21)

Built 2026-12-25. Code: `lib/game_table/src/table.js` and `reducer.js`; `src/table/makeroom.js`; `trimLog` in `src/characters.js`. Tests: `tests/table-long.spec.mjs`, `lib/game_table/test/cut.test.mjs` (run by the first of them).

## The trouble
Full auto, four bots, ludicrous speed (seed 33): after about 4 minutes the log held 1,900 ops and 266 KB, the bag 88 KB, and folding the whole log on every op took 135 ms against 10 ms at the start. A browser gives about 5 MB, and a full one was not said.

## 1. Fold only what is new (library)
`reduce(ops, game, from)` goes on from a state without changing it. When all new ops sort after the last one folded, only they are folded; otherwise the log is folded again from the cut. Each author's highest seq and gapless count are kept as ops arrive.

So a game's reducer must not change the state it is given, and the state must be plain JSON. A test folds a real game one op at a time with every state frozen.

## 2. The cut (library)
`{n, l, by, vv, st}`: the state after every op up to lamport `l`, how far each author reaches into it, who made it, and a number that only grows.
- **Who**: the host's device, when the log holds 1,200 ops or more (half a second later, so that a catch-up can land first). It folds all but the newest 400. Not while another device says it has a newer cut.
- **Sent** as `{t: 'cut'}` in parts of 48,000 characters: to everybody when made, and to a peer whose `vv` message gives a lower cut number (`cn`), before the ops. Any device that holds a cut passes it on, so that the host need not be there.
- **Taken** when its number is higher and it was made by the host; since MD-20 it is signed, somebody who was away follows the signed host moves it carries, and somebody not yet seated takes it from whoever let them in (`signed-table.md`).
- **After taking it** a device drops what it covers (`op.l <= l`, or `op.s <= vv[author]`) and folds the rest on top. An op at or below `l` that is not in the cut came too late: everybody leaves it out, and its author gets `refused` with `late: true` (the game says so in a line).
- An author's seq never goes back, so refused ops leave a gap. The next cut's `vv` is the highest seq it holds, which closes it.
- **A new host** goes on from the cut they have.

The protocol was 2 (3 since MD-20, `signed-table.md`). A peer of another version is not merged with, and is told so in words (the older side cannot be: its code ignores newer messages).

## 3. What is kept on the device
- `{v: 3, meta, lamport, cut, ops, keys}` (2 before MD-20, without keys). An older save is read. A newer one is left as it is, the table says a newer version is needed, and no new table is started over it.
- A character's log grew to 1,000 lines. Now only the newest 200 of the lines a fight writes are kept (rolls, HP, conditions, concentration, death saves, slots, pools). Notes, levels, XP, coins, items, traits and rests stay.
- Already bounded: the bag's roll log (200), automatic snapshots (3; 12 in all), places left (60), the world's places (200, 60 pictures).
- When a write fails (table, snapshots, bag): the oldest automatic snapshot goes first, then the record of the place left longest ago, and the write is tried again. Only then does a line say, once: "This device is full. The game goes on, but a reload loses it."

## Limits
- A host that plays 400 ops or more while cut off from the others makes a cut without what they did meanwhile; that is then left out.
- While the host is away nobody cuts, and the log grows until they are back.
- A save from before is read; a game version from before cannot read the new save.
