# When the DM drops out (MD-18)

Built (MD-18, monsters' numbers MD-66): `src/table/standin.js` (rules, pure), `standinpane.js` (devices), `tests/table-standin.spec.mjs`. A phone that is empty or lost must not end the evening for the others.

## What is lost, and what is not
The table itself (map as published, tokens, HP of characters, turn order, journal, world map) is on every device. Only on the DM's device: hidden monsters, their HP and AC, loot, secret doors, the story to come, places as they were left, the sheets of bots and held seats.

**No copy of that goes to a player's device beforehand**: it would put the hidden things where they must never be. So a stand-in starts from what everybody knows.

## Taking over
- The DM is offline for 60 s (`AWAY_MS`): everybody sees a quiet note "The DM is away". The one who may stand in gets a button "Run the table until they are back". No countdown, nothing by itself: a phone in a pocket is offline too.
- Who may: the host; when the DM is the host, the member who has been here longest of the others. The op is `g/dm {to: self, standin: true}`. The reducer cannot see who is online, so it checks only that right; the button is what waits for "offline". It sets `g.standin = {id, for: <the DM who was away>}` and tells it in the log. If the stand-in drops out too, the one next in line may stand in, and `for` stays.
- The stand-in's device then:
  - takes the published map as its own record: nothing hidden, no secrets. What is under the fog stays unknown; "Roll the scene" and new maps work as always. The world map everybody knows is taken over too, so it is not begun anew.
  - gets tracker rows for the monsters in sight as "Rebuild from table" makes them, with AC and HP made on this device (MD-66, below).
  - rebuilds a playable sheet for each seat (a held character, bot or not) from the public card and the rule set (class, level, starting gear), marked as visiting (`handover.js` `visitSeats`), HP from the table.

## Monsters' numbers (MD-66)
The table never knew them, so the stand-in's device makes its own (`fillRows`):
- AC and maximum HP from this device's monster records, by the name without the trailing number. A monster it does not know (somebody's own, or renamed) gets AC 12 and 20 HP (`UNKNOWN`). The rows are edited by hand like any DM row.
- Current HP from the health everybody sees, the top of the band: healthy = maximum, bloodied = half, critical = a quarter (at least 1), defeated = 0. HP the table showed exactly stays.
- Nothing is sent for this.

The device keeps a **watch** (`startWatch`, `noteWatch`): HP at the start and now, who fell or fled, newcomers. It goes home inside the private `standback` whisper (`reportOf`): damage done (less than 0: healed), fallen, newcomers. All of these are numbers the stand-in's device made itself.

## Coming back
- The DM who was away sees "X runs the table while you were away" with **Take it back** and **Leave it with X**. Take it back = `g/dm {to: self, back: true}`, allowed only for `g.standin.for`; it clears `standin`. "Leave it" = `g/dm {leave: true}` clears it too.
- "Another map since" is `g.standin.moved`: the stand-in left the map, or put one of another size or name on the table.
- Same map: their own record counts again (hidden things are still there), with what is open now as open. Their tracker takes whose turn it is, who fell, the HP the table shows, and newcomers. Where a monster's health band is no longer that of the DM's own number, the band is the guess until the report is in (`trackerSince`).
- The report (`homeRows`, applied once): the DM's own HP less the damage done, less what the DM has done since coming back, within 0 and the maximum, and never above what the table showed (so an earlier stand-in's damage counts). Whoever fell is at 0; one that has left the table leaves the tracker too. One whom the numbers now put at 0 falls, in a fight by `g/down`. Newcomers take the stand-in's HP. A report for another map is dropped.
- Another map: their record of the old one goes to their world; they get the public map at once, and the stand-in's device whispers its own record (hidden things of the new map) which then replaces it.
- Sheets: their own are kept as they are, HP from the table. XP, coins and new items from the stand-in's time are added (`takeGains`), from a `standback` whisper. Not `merge()`: the stand-in's sheet is a rebuilt one, and taking its values over would overwrite the real ones.
- An ordinary hand-over to the DM who was away works the same way.

## Limits
- A stand-in's monster numbers are estimates: a monster may fall sooner or later than it would have with the DM, and HP somebody typed for it is not known.
- Autopilot for monsters is this device's setting: a stand-in who plays a character turns it on, or plays the monsters by hand, like any DM who also plays.
- With two stand-ins in a row, only the last one's report arrives; the first one's damage counts as far as the health band shows it.
- A report that never arrives leaves the band guess. A monster that fell and left the table stays in the DM's tracker then, off the board.
- When the party is on another map, the old place is kept with the monsters as the DM left them.
- What the stand-in's play did to seats beyond HP, XP, coins and new items (slots, potions drunk) does not go home.
- If the stand-in is gone when the DM takes the table back, XP and loot of their seats arrive when both are there again; the record of a new map does not arrive if the DM has changed the map by then.
- When the one next in line is away too, nobody can stand in.
- A phone that has lost its own network sees the DM as away. If it takes over, the DM is asked when they meet again.

## Tests
`tests/table-standin.spec.mjs`. Reducer: who may, who may not, back only for the one who was away, another map noticed; the record and tracker on return; the gains. Two pages in one browser: the DM's page goes, the note and the button appear (`window.__pdAwayMs`), the stand-in moves a held character and ends a turn; nothing hidden is on the stand-in's device; the DM returns, takes it back, and the hidden monster is still hidden there, with the damage taken off the DM's own number. MD-66: the fill and the way back (pure); a bot and the autopilot finishing a fight under a stand-in; the DM returning when the party is on another map.
