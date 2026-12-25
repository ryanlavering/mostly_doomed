# Game module contract (game_table 0.2)

A game is a plain object `{id, init(), reduce(g, op, ctx), onLeave(g, uid, ctx)}`. The table core owns members, host, invites, op log and sync; the game owns everything else.

- `init()` returns the initial game state (JSON-able).
- `reduce(g, op, ctx)` must be **pure and deterministic**: no clock, no randomness, no I/O. Return the same `g` object when an op is invalid. Only ops with `op.k` starting `g/` reach it; `op = {a: author uid, s: per-author seq, l: lamport, k, d}`. Do not trust `d`: validate and clamp. If it throws, the fold skips that op (and logs) instead of breaking the table.
- `ctx`: `isActive(uid)`, `host` (current host uid), `order` (active member uids in join order), `l` (this op's lamport; an ordering key, **not a time**).
- `onLeave(g, uid, ctx)` runs when a member leaves.
- Every op is visible to every member. Never put private data in an op. For private traffic use `table.whisper(uid, data)` (not logged; receiver gets the `whisper` event `(fromUid, data)`).
- Writes: `table.submit('g/<kind>', data)`. Reads: `table.view().game`.
- Transport: `new Table({appId, game, net})`; `net` defaults to Trystero (`net.js`); `net-loopback.js` runs several tables in one browser (tests, demos).
- Sync: version-vector gossip on join and every 20 s; ops are sent in chunks of 200; messages carry `pv` (protocol) and those of another version are not merged (the newer side says so). Ops are signed by their authors (README, "Signed actions"), so a game may believe `op.a`.
- Persistence is debounced; `view().persistError` is set when storage is full (the table keeps working but will not survive a reload).
