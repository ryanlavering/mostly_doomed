# Encounter snapshots (PD-348.10)

Owner request (2026-12-20, phone review). An encounter has an **initial** state (taken when Start encounter is pressed), optional DM **snapshots** during play, and a **final** state. End encounter marks the state final and returns to the editor holding it. Reset / Start over discards the current state (no auto-final) and returns the editor to the initial state. State includes all map data, placements and table rules. Owner added: snapshots include **HP**, so play can resume at the same spot; the next encounter starts on a **new map** and players arrive with the HP they had at the end of the last one, unless they rest.

This replaces the interim Start over (7e0127f), which clears to no map.

## What "state" is: three layers

| Layer | Lives | Contents | Travels in an op? |
|---|---|---|---|
| Public | every device, rebuilt from the op log | `g.map` (projected, plus `bg` hash), `pos`, `enc` (phase, round, order, turn, acts, down, report), `loot`, `found`, `tpl`, `oa`, `reacted`, `use`, `mode` (movement and diagonals) | yes (`g/restore`) |
| DM-local | the DM's device only | the full map record in `pd.table.map.<room>` (terrain, `unrevealed`, `secret`, `staged`, `loot`, `hiddenRows`, `bg`), the legacy tracker `bag.init`, local rules (`pd.table.los` line of sight, `pd.table.automon`, `pd.table.showmon`) | never: secrets stay secret |
| Party | each player's own device sheet | HP, conditions, per character. The public card (`g.cards[uid].card`) mirrors current HP and conds | via the existing `g/fx` damage/heal mechanism |

A snapshot is `{kind: 'initial'|'snap'|'final', label, at, round, pub, local, tracker, rules, party}`. `party` is `{cid: {hp: {cur, max}, conds}}` read from the public cards at capture time.

Stored DM-local at `pd.table.snap.<room>`: one `initial`, one `final`, up to 12 `snap` (oldest dropped). Never sent to players.

## Flow

1. **Start encounter**: capture `initial` first, then submit `g/enc`. The editor state at that moment is what Reset returns to. Pressing Start again later replaces it.
2. **Snapshot** (DM, in play): button in the Encounter card and in a Snapshots fold in More. Auto-label "Round 2, Thorn's turn", editable. A list with Restore and Delete.
3. **End encounter**: capture `final` (kind marks it), submit `g/enc stop`. The editor opens on exactly that state: the map as left, HP as left. The mode badge goes back to Design. Nothing else to do.
4. **Reset / Start over** (confirmed, not offered as the default; wording: "Go back to how this encounter started? Play so far is discarded."): restore `initial`. No final is written.
5. **Restore snapshot** (confirmed, same card): same machinery, but it keeps `enc` so play resumes mid-round at that token's turn.
6. **Next encounter**: Move the party to… (`enterMap`: `g/leave`, load saved map) starts a new design on a new map. `g/leave` clears `pos`, `enc` and `oa` but not `cards`, and HP lives on the sheets, so players already arrive with their HP. Nothing to build for the carry-over; it needs a test. Rest is the existing manual step on the sheet. A Reset in the new encounter returns to its own `initial`, whose party HP is the arrival HP.
7. A session with no `initial` (old local data from before this feature, the owner's "old encounter in local mem"): Start over falls back to the interim clear, with a note saying so.

## Restoring: the mechanics

- **Public layer**: new DM-only reducer op `g/restore {pub}`. It replaces `map`, `pos`, `enc`, `loot`, `found`, `tpl`, `oa`, `reacted`, `use`, `mode`, and empties `fx`, `dreq`, `reqs`. It validates with the same sanitizers as `g/map` and `g/place` (decode the map; `pos` through `stands`; `enc` shape-checked), so a bad payload is dropped, never half applied. The payload is the public layer only, so no op ever carries a secret.
- **DM-local layer**: write the stored record back with `importLocal` and `applyInit` (tracker) and the rules keys, then reset `st.local`/`localSig`.
- **Party HP**: compare the snapshot's `party` HP with current public cards. For each difference submit `g/fx` heal or damage of the delta (the existing "For your character" tap card on the owner's device). Characters seated on the DM device (bots, `g/seat`) apply automatically through `charOps.hp`. Conditions use the same route where a card carries them; if not, list them as a note on the fx label. **v1 accepts one tap per player**; an auto-apply `g/restore` acknowledgement is a later refinement.
- Players see a one-line notice: "The DM went back to <label>."

## Edge cases

- `g/fx` needs the character on the map (`g.pos[key]`). Restore the public layer first so the token is back, then submit the deltas.
- A character present in the snapshot but gone now (left the table): skip. A new character not in the snapshot: untouched, left at its current HP and not placed.
- Hidden monsters (`staged`) and their `hiddenRows` come back with the DM-local layer, so a Reset also un-reveals what was revealed.
- Reveal by line of sight re-runs from the restored map: the revealed region is the `unrevealed` set, restored with the record.
- The background image stays in its store; only the hash travels.

## Build order

| Step | Scope | Test |
|---|---|---|
| S1 | `src/table/snapshot.js` (pure): `capture(g, local, tracker, rules)`, `layers`, size cap, 12-snap ring, serialise. Reducer op `g/restore` | pure specs: capture then restore round-trips `pos`, `enc`, loot; a bad payload is refused |
| S2 | Start captures `initial`; End captures `final`; Reset restores `initial`; replaces the interim Start over | extend `tests/table-startover.spec.mjs`: start, move, Reset puts the token back; End then editor shows the final positions |
| S3 | Snapshot button, label, Snapshots fold with Restore/Delete | UI spec: snapshot in round 2, finish the fight, restore, resume at the same turn |
| S4 | HP: party delta via `g/fx`, bot seats automatic | two-device spec: damage a character, restore, the player's tap card heals the right amount |
| S5 | Notice to players, next-map carry-over test, old-session fallback | two-device spec |

## Open questions for the owner

1. Auto-snapshot at each round start (keep the last 3), as an undo for DM mistakes? Recommend yes; it costs nothing and removes the need to remember to snapshot.
2. Player HP restore needs one tap per player in v1. Acceptable, or must a Reset heal everyone silently?
3. Should End encounter be offered a "Save as final" label or is the automatic final enough? Recommend automatic.
