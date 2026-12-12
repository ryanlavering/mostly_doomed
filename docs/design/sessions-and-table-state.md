# Sessions and table state (draft 1, 2026-12-11)

Owner request: see monsters "on the table" (DM first, players too), show other game state on player screens, and treat a D&D session as a **game** that can be started, paused, saved, loaded and ended. Long-running sessions are unlike one-and-done games (Yacht), so save/load is central.

## What exists today
- The bag already holds the live state: initiative rows (with HP, AC, conditions, secret flag, pack source), characters, roll log, monster presets. `bagFileJSON` is the save format (secret rolls filtered by `publicLog`).
- Tracker (DM kit tier 1) is the DM view of combat. Linked PCs (`cid`) mirror sheet HP.
- Table sharing (PD-259, `docs/design/table-sharing.md`) is the transport for a second screen; not built.

## Proposal: a "session" is a game
1. **Game area gets a D&D session type** next to the one-shot games. A session record = `{id, name, state: active|paused|ended, created, updated, notes}` plus a pointer to the bag state it owns (characters, init rows, log, party purse, DM notes).
2. **Lifecycle:** Start (names it, picks characters) → Pause (stops the clock, keeps the table state) → Save (writes a session file: bag subset + session record, versioned) → Load (replaces table state after a confirm) → End (marks ended, offers export; ended sessions stay readable, not editable).
3. **Autosave** to localStorage under a session id on every change (debounced); explicit "Save to file" for backup and moving devices. Loading lists local sessions and file import.
4. **Separation of concerns:** per-character data stays in the bag (characters live across sessions). The session owns only table state: initiative/encounter, DM notes, current scene, party purse, roll log slice.

## Where state shows on screens
- **DM view:** tracker as now; later a DM screen (hidden rolls, notes, monster stat cards from packs, `isSecret` already marks hidden rolls).
- **Player view ("Table" strip in the game area):** turn order with the active combatant highlighted, monsters shown by name and a **health band** (unhurt / bloodied / near death / defeated) rather than numbers by default, conditions as chips, own HP and conditions exact. DM can reveal exact numbers per monster. Hidden combatants (ambush) are omitted until revealed.
- A monster row gets a `visibility` field: `hidden | band | exact`. Tracker default is `band`.
- Phone: the strip collapses to "Round 3 · Thorn's turn · next: Goblin 2" and expands on tap; the Log tab ⚔ badge already points at it.

## Dependencies and order
1. Local session record + save/load/end on one device (no sharing needed). Needs the Game-area entry and a session file format (reuse the pack-style versioned JSON).
2. Monster visibility field and the player-facing Table strip (works on one shared device, e.g. a tablet at the table).
3. Table sharing (PD-259): the DM device publishes the *player-visible projection* of session state; players subscribe. The projection function (filter hidden rows, convert HP to bands, drop secret rolls) is written in step 2 so sharing only needs a transport.
4. DM writes player HP/conditions (needs sharing and permissions).

## Open questions (answered by the owner, 2026-12-11)
- Timers: pause when the app is closed; timers count only time with the app open. (Timers themselves are still not tracked in v1.)
- Sessions: several saved sessions, not just one active; they can run in parallel.
- Ended sessions are deletable (confirm; export first is suggested).
- Health bands: fixed thresholds: Healthy > 50%, Bloodied <= 50%, Critical <= 25%, 0 defeated. Not DM-configurable in v1.

## Money and item costs
Players have no money yet. Proposal: a **purse** on the character (`cp/sp/ep/gp/pp`, integers, with a "convert/make change" helper) and an optional party purse in the session. Item costs come from pack `cost` strings (e.g. "15 gp"), parsed to copper for compare/buy/sell. A character item can remember its source pack entry so the cost is shown on the sheet. Buying = subtract from purse (Undo supported like healing items); selling = add at a configurable fraction (default half). Treasure from encounters adds to the party purse. Not built; cards filed.
