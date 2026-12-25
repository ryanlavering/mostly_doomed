# Long games (MD-21)

Measured 2026-12-25, Full auto, four bots, ludicrous speed (seed 33): after 200 s the log holds 1,700 ops, 255 KB in localStorage, and grows by about 77 KB a minute. The bag grew from 25 to 74 KB, the snapshots from 27 to 71 KB. A browser gives about 5 MB. When it is full the game goes on, but no longer survives a reload, and nothing says so (`view().persistError` is not shown). Every op also folds the whole log again, so each step costs more than the one before.

## 1. Fold only what is new (lib/game_table)
`reduce` can go on from a state. When all new ops sort after the last one folded, only they are folded; otherwise the log is folded again from the last cut (2). The result is the same as a full fold, whatever the order of arrival: a test folds shuffled logs both ways and compares.
`submit` and `vv` look through all ops for the highest `s`: keep that per author.

## 2. The cut (lib/game_table)
The library's own idea, no game knowledge in it. A cut is `{n, l, vv, st}`: the state after every op up to lamport `l`, which of each author's ops are in it, and a number that only grows.
- **Who**: the host's device, when the log holds 1,200 ops or more. It folds all but the newest 400 into the cut and drops them. Alone at the table it is the same.
- **Sent** as a message (`{t: 'cut', …}`), not as an op: to everybody when it is made, and to a peer whose `vv` lies below it, before the ops that follow. In parts when it is large (see how ops are sent in 200s).
- **Taken** from the host only, when its `n` is higher; somebody who has just joined and has no state yet takes it from whoever lets them in, as they take the ops today.
- **After taking it** a device drops the ops it covers, folds the rest on top, and its `vv` starts at the cut's. An op at or below `l` that is not in the cut came too late: everybody leaves it out, its author too, who gets the event `refused`. That can happen only to somebody who was offline for more than 400 ops while still playing.
- **A new host** goes on from the cut they have.
- State has to be plain JSON: a test takes a real game, sends its state through JSON and folds on from both; they must stay equal.
- The protocol goes to 2. Peers of another version are told so in words, not left out in silence.

## 3. What is kept on the device
- `{v: 2, meta, lamport, cut, ops}`. A save without `v` is read as today. One from a newer version is left as it is, and the table says that a newer version of the game is needed.
- Look at why the bag and the snapshots grow, and put a bound on each. Nothing a player would miss may go: the oldest automatic snapshots first, never one made by hand; rolls beyond what any screen shows.
- When a write still fails: first drop the oldest automatic snapshots and the oldest records of left places (journey.js does that for itself already), try again, and only then say it: a quiet line, once, that does not stop play: "This device is full. The game goes on, but a reload loses it."

## Done when
- The same soak for ten minutes stays below 1 MB in all, and an op costs the same at the end as after a minute (give the numbers).
- Two devices over the loopback net agree after a cut; one that joins after it, one that was away over it, and a new host do too.
- A reload after a cut brings the same game back; so does a save from before this change.
- Undo, going back to a snapshot, handing over the DM role and standing in work after a cut.
