# Signed actions (MD-20)

Built 2026-12-25. Code: `lib/game_table/src/table.js`, `identity.js`, `net.js`. Tests: `lib/game_table/test/signed.test.mjs`, `tests/table-signed.spec.mjs`.

**The hole.** The table is a log of actions that every device passes on. `op.a` says who did it, but only the direct sender is known for certain, so somebody at the table with a changed page could write actions in another's name, the DM's too. A cut of the log (MD-21) names its maker in `by`, and that is only a claim as well.

**What it is not.** Players still see everything that is in the public log; rolls are still made on the roller's device; a member can still say foolish things in their own name. This is about names only.

## How

- A member's id is already the hash of their device's public key (Trystero's `userId`). So a signature needs no accounts: whoever has the public key can check that it belongs to the id, and that it signed the action.
- **Action**: `{a, s, l, k, d, g}`; `g` = signature by `a` over `game_table/op/1`, the table's id and `[a, s, l, k, d]` as JSON after one round trip through JSON. The table's id stops an action of one table being played into another.
- **Keys**: each device keeps `{uid: public key}` with the table, sends the ones it has along with what it sends, and takes one only if it hashes to the id.
- **Checked** when it arrives from another device, once, before it is held, saved, folded or passed on. Not checked again when read from one's own storage. An action that fails is dropped, counted, and never passed on. One whose key is not there yet waits (bounded), it is not lost.
- **Own actions** show at once; the signature is made in the background and the action goes out when it has one. The order in which one's own actions go out stays the same.
- **Cut**: signed by its maker over all its content. It counts when the maker is the host as this device knows it. Somebody who was away gets with the cut the signed `handoff` and `leave` actions that moved the host since the table began (`hosts`, few), and follows them from the host they knew to the maker; no such chain, no cut. A newcomer has no state: they take the cut from the member who let them in, whose id they know from the invite.
- **Transport**: `net.js` gives `sign(text)`, `verify(uid, key, text, signature)` and `key()`. A transport without them (the loopback one for tests and demos) has no signatures, and nothing is asked for.

## Going over

Protocol 3, saved table 3. A table saved by version 2 opens: the device signs its own actions; those of others stay on this device but are not passed on; the host cuts at once, over everything, so that everybody starts from one signed cut. The same people, the same game; everybody reloads once.

## Found while building

- **The start of the table.** A member could sign a `create` of their own dated before the real one and be the host from then on. The invite now passes on who founded the table (`meta.founder`), and only their `create` is taken.
- **Order.** What is said after an action (a whisper, a cut) leaves after it, though the signature takes time.
- **The vendor file** does not give out the identity. `identity.js` reads the record Trystero stored (same database and key) and hands Trystero that identity, so ids are unchanged and nothing was rebuilt.
- **A leave names no successor**, so `hosts` carries every `leave`, not only the host's.
- **The upgrade's cut** takes its number 1000 up, so no unsigned cut anybody holds counts as newer. A member away over both a change of host and the upgrade has no signed chain and needs a fresh invite.

## Left out

Somebody who signs two different actions with one number (devices could then differ): noted, not solved. Limits on how fast one member may write. One-time invites are worth having: an invite that has let somebody in asks again for each further person, as now, and ends after its time.
