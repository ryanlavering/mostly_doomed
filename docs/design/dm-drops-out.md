# When the DM drops out (MD-18)

Not built yet; this is the plan. A phone that is empty or lost must not end the evening for the others.

## What is lost, and what is not
The table itself (map as published, tokens, HP of characters, turn order, journal, world map) is on every device. Only on the DM's device: hidden monsters, their HP and AC, loot, secret doors, the story to come, places as they were left, the sheets of bots and held seats.

**No copy of that goes to a player's device beforehand**: it would put the hidden things where they must never be. So a stand-in starts from what everybody knows.

## Taking over
- The DM is offline for 60 s: everybody sees a quiet note "The DM is away". The one who may stand in gets a button "Run the table until they are back". No countdown, nothing by itself: a phone in a pocket is offline too.
- Who may: the host; when the DM is the host, the member who has been here longest of the others (`ctx.order`). The op is `g/dm {to: self, standin: true}`. The reducer cannot see who is online, so it checks only that right; the button is what waits for "offline". It sets `g.standin = {for: <old dm>, map: <count of maps so far>}` and tells it in the log.
- The stand-in's device then:
  - takes the published map as its own record: nothing hidden, no secrets. What is under the fog stays unknown; "Roll the scene" and new maps work as always.
  - gets tracker rows for the monsters in sight as "Rebuild from table" makes them (`tests/table-dm.spec.mjs`).
  - rebuilds a playable sheet for bots and held seats from the public card and the rule set (class, level, starting gear), marked as visiting (`handover.js`, `here`), HP from the table.

## Coming back
- The old DM sees "X runs the table while you were away" with **Take it back** and **Leave it with X**. Take it back = `g/dm {to: self, back: true}`, allowed only for `g.standin.for`; it clears `standin`. "Leave it" clears it too.
- Same map as when they left: their own record counts again (hidden things are still there), with what is open now as open. Another map since: their record of the old one goes to their world, and the stand-in's device whispers its record through the offer that exists.
- Sheets: their own are taken back as they are, HP from the table; XP, coins and items gained meanwhile come from the stand-in's offer with `merge()`.

## Tests
Reducer: who may, who may not, back only for the one who was away. Two pages in one browser: the DM's page closes, the note and the button appear (time set by the test), the stand-in moves a bot and ends a turn; nothing hidden is on the stand-in's device; the DM returns, takes it back, and the hidden monster is still hidden there.
