# game_table

Serverless "table" for multi-device play. Standalone spike with a stand-in game (highest die).

- `src/table.js` core (no DOM): invites, admission, op-log sync, persistence. `src/reducer.js` pure state fold.
- Long tables: at 1200 ops the host folds all but the newest 400 into a **cut** (`{n, l, by, vv, st}`: the state up to lamport `l`, and how far each author reaches into it), sends it in parts and everybody drops what it covers. An op at or below `l` that is not in the cut came too late: everybody leaves it out and its author gets `refused` with `late: true`. So the state a game keeps must be plain JSON and its reducer must not change what it is given.
- Signed actions (protocol 3, saved table 3). A member's id is the hash of their device's public key (`src/identity.js`, the identity Trystero stores), so no accounts are needed. An action is `{a, s, l, k, d, g}`, `g` the author's signature over the action and the table's id; devices keep `{uid: key}` and send keys along. What arrives is checked once, before it is held, saved, folded or passed on; what fails is dropped and counted (`table.dropped`); what has no key yet waits (at most 1000). Our own actions show at once and leave when signed, in order (a `whisper` stays behind them). Only the founder's `create` is taken. A cut is signed by its maker and counts when the maker is the host as this device knows it, following the signed host moves it carries (`hosts`); a member not yet seated takes one only from whoever let them in. A transport with `sign(text)`, `verify(uid, key, text?, signature?)` and `key()` is checked (Trystero's, `net.js`); one without (loopback) is not.
- A full storage asks `makeRoom()` (an option) to free something before `view().persistError` is set. Tests: `node test/reducer.test.mjs`, `node test/cut.test.mjs`, `node test/signed.test.mjs` (in-memory net in `test/hub.mjs`, with real keys for the last). `src/net.js` is the only file that loads Trystero.
- Game seam: `{id, init(), reduce(g, op, ctx), onLeave(g, uid, ctx)}`; table ops with kind `g/*` are routed to it. See `src/game-highest-die.js`.
- UI seam: `mountTable({root, appId, game, renderGame})` in `src/ui.js`; `renderGame({table, view, $})` draws the game; it writes with `table.submit('g/…', data)`.
- Overlay onto pretty_dice: copy `src/` + `vendor/table-vendor.js`, write a pretty_dice game module (ops for rolls / sheet edits), mount beside the existing UI.

Needs HTTPS (or localhost) for camera and crypto. Rebuild vendor: `npm run vendor`. Tests: `npm run serve`, then `node test/reducer.test.mjs`, `node test/qr.mjs`, `npm test` (e2e, uses public Nostr relays).

A table contacts nobody until its first invite is made (`quiet` rooms in `src/net.js`, `meta.alone`).

Known limits (spike): two tabs in one browser profile are the same player; no TURN (strict NATs may fail); signatures are about names only: a member can still say foolish things in their own name, date them as they like (a former host can write actions dated to when they were host), or sign two different actions with one number (devices could then differ); nothing limits how fast one member writes. Going over from version 2, the host cuts everything into one signed cut; a member who was away both over a change of host and over that upgrade cannot follow it and needs a fresh invite. Dice are rolled on the roller's device.
