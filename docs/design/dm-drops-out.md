# When the DM drops out (MD-18)

Built (MD-18): `src/table/standin.js` (rules, pure), `standinpane.js` (devices), `tests/table-standin.spec.mjs`. A phone that is empty or lost must not end the evening for the others.

## What is lost, and what is not
The table itself (map as published, tokens, HP of characters, turn order, journal, world map) is on every device. Only on the DM's device: hidden monsters, their HP and AC, loot, secret doors, the story to come, places as they were left, the sheets of bots and held seats.

**No copy of that goes to a player's device beforehand**: it would put the hidden things where they must never be. So a stand-in starts from what everybody knows.

## Taking over
- The DM is offline for 60 s (`AWAY_MS`): everybody sees a quiet note "The DM is away". The one who may stand in gets a button "Run the table until they are back". No countdown, nothing by itself: a phone in a pocket is offline too.
- Who may: the host; when the DM is the host, the member who has been here longest of the others. The op is `g/dm {to: self, standin: true}`. The reducer cannot see who is online, so it checks only that right; the button is what waits for "offline". It sets `g.standin = {id, for: <the DM who was away>}` and tells it in the log. If the stand-in drops out too, the one next in line may stand in, and `for` stays.
- The stand-in's device then:
  - takes the published map as its own record: nothing hidden, no secrets. What is under the fog stays unknown; "Roll the scene" and new maps work as always. The world map everybody knows is taken over too, so it is not begun anew.
  - gets tracker rows for the monsters in sight as "Rebuild from table" makes them.
  - rebuilds a playable sheet for each seat (a held character, bot or not) from the public card and the rule set (class, level, starting gear), marked as visiting (`handover.js` `visitSeats`), HP from the table.

## Coming back
- The DM who was away sees "X runs the table while you were away" with **Take it back** and **Leave it with X**. Take it back = `g/dm {to: self, back: true}`, allowed only for `g.standin.for`; it clears `standin`. "Leave it" = `g/dm {leave: true}` clears it too.
- "Another map since" is `g.standin.moved`: the stand-in left the map, or put one of another size or name on the table.
- Same map: their own record counts again (hidden things are still there), with what is open now as open. Their tracker takes whose turn it is, who fell, the HP the table shows, and newcomers.
- Another map: their record of the old one goes to their world; they get the public map at once, and the stand-in's device whispers its own record (hidden things of the new map) which then replaces it.
- Sheets: their own are kept as they are, HP from the table. XP, coins and new items from the stand-in's time are added (`takeGains`), from a `standback` whisper. Not `merge()`: the stand-in's sheet is a rebuilt one, and taking its values over would overwrite the real ones.
- An ordinary hand-over to the DM who was away works the same way.

## Limits
- Monsters in sight have no HP or AC on the stand-in's device (the table never knew them): damage to them is kept by hand, and the stand-in decides who falls.
- What the stand-in's play did to seats beyond HP, XP, coins and new items (slots, potions drunk) does not go home.
- If the stand-in is gone when the DM takes the table back, XP and loot of their seats arrive when both are there again; the record of a new map does not arrive if the DM has changed the map by then.
- When the one next in line is away too, nobody can stand in.
- A phone that has lost its own network sees the DM as away. If it takes over, the DM is asked when they meet again.

## Tests
`tests/table-standin.spec.mjs`. Reducer: who may, who may not, back only for the one who was away, another map noticed; the record and tracker on return; the gains. Two pages in one browser: the DM's page goes, the note and the button appear (`window.__pdAwayMs`), the stand-in moves a held character and ends a turn; nothing hidden is on the stand-in's device; the DM returns, takes it back, and the hidden monster is still hidden there.
