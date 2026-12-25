# game_table

Serverless "table" for multi-device play. Standalone spike with a stand-in game (highest die).

- `src/table.js` core (no DOM): invites, admission, op-log sync, persistence. `src/reducer.js` pure state fold.
- Long tables: at 1200 ops the host folds all but the newest 400 into a **cut** (`{n, l, by, vv, st}`: the state up to lamport `l`, and how far each author reaches into it), sends it in parts and everybody drops what it covers. An op at or below `l` that is not in the cut came too late: everybody leaves it out and its author gets `refused` with `late: true`. So the state a game keeps must be plain JSON and its reducer must not change what it is given.
- A full storage asks `makeRoom()` (an option) to free something before `view().persistError` is set. Tests: `node test/reducer.test.mjs`, `node test/cut.test.mjs` (in-memory net in `test/hub.mjs`). `src/net.js` the only Trystero-aware file.
- Game seam: `{id, init(), reduce(g, op, ctx), onLeave(g, uid, ctx)}`; table ops with kind `g/*` are routed to it. See `src/game-highest-die.js`.
- UI seam: `mountTable({root, appId, game, renderGame})` in `src/ui.js`; `renderGame({table, view, $})` draws the game; it writes with `table.submit('g/…', data)`.
- Overlay onto pretty_dice: copy `src/` + `vendor/table-vendor.js`, write a pretty_dice game module (ops for rolls / sheet edits), mount beside the existing UI.

Needs HTTPS (or localhost) for camera and crypto. Rebuild vendor: `npm run vendor`. Tests: `npm run serve`, then `node test/reducer.test.mjs`, `node test/qr.mjs`, `npm test` (e2e, uses public Nostr relays).

Known limits (spike): two tabs in one browser profile are the same player; no TURN (strict NATs may fail); ops are trusted once inside the table (no per-op signatures); dice are rolled on the roller's device.
