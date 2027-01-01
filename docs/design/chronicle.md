# The chronicle: the story as one account you can zoom into (MD-263)

Status: accepted, 2026-12-31. Built: step 1 (the record, src/table/chronicle.js) and step 2 (the timeline, src/table/account.js and storyline.js; the running log reads the record). Step 3 (the world from above behind the compass, src/map/isoworld.js, drawn by src/table/worldpane.js; the flat map is a button away, for that look only). Step 4 (the map of the moment beside the timeline, src/table/moment.js and momentpane.js). Step 5 (playing it, src/table/storyline.js; files, src/table/storyfile.js; the long test games save one). The Journal page is gone; what was for the DM alone is the page Stories to come.

Owner, 2026-12-31: one linear account of the game and its story, "viewed with different filters to highlight the information of interest", with "the ability to zoom in on the data in the timeline by adding more layers"; mixed with maps as they were at the time, linked both ways; and a zoomed-out isometric view of the world with the party's path drawn through it. It should tie in with the recording, replay and snapshot work.

Owner, later the same day, on where it lives: the map button on the main screen opens the new world map, which becomes the main map view, "with flat as a backup / alternative"; beside that compass a new button with a book opens the timeline; and the running log on the main screen "is a different view on the same info in the chronicle".

## One record, three views

| View | Opened by | Shows |
| --- | --- | --- |
| Running log | always on the main screen | the newest lines, at the depth Turns |
| Timeline | the book, beside the compass | the whole account, with depths and filters |
| World map | the compass | the world from above with the party's path, one level clear at a time (MD-280, world.md); a switch shows the flat map instead, until the sheet is closed |

No view keeps a list of its own: all three read the record. The record in memory comes first and storage second, so the log works where nothing can be stored. A device that joins or reloads fills it from `g.events` before the first draw. A line that waits for its blow on the board, or is struck out by Undo, does so in the view, by the row's id.

## What there is, and what is missing

| Have | Where | Falls short because |
| --- | --- | --- |
| Events as facts, public by construction | `g.events` (src/table/events.js) | only the last 60 are kept |
| Story notes and facts | `g.story`, `g.saga` | not tied to the moment they were found |
| The world: places on a 3D grid, joined by ways | `g.world`, src/table/worldpane.js | where things are, not when the party was there |
| Walks and strikes, played on the board | src/map/walk.js, motion.js | gone once played |
| Snapshots of the public table | src/table/snapshot.js (`pubOf`) | twelve at most, for restoring, not reading |
| Score sheet | src/table/tally.js | sums only |
| Replay page of the playtests (feed, scrubber, "now" line) | an artifact made from screenshots | pictures of screens, not data; megabytes per game |

So the first piece is a record that lasts. Everything else reads it.

## The record

One list per game, written as things happen, each row stamped with: running number, the clock of the game, the place (`g.world` id), the fight and round.

- **chapter**: the party enters a place: its name, and by which way.
- **event**: what `g.events` got, unchanged.
- **story**: a note, a fact, a choice made, an end.
- **walk**: key and path, as in `g.walks`.
- **put**: who stands somewhere, or is gone, without having walked: set down, moved by a hand, taken off the map.
- **key frame**: the public map as far as seen, positions, who is down. At each arrival, at the start and end of each fight, and every few rounds in long ones. Also when a good part more of the place has come to light. Between two frames the walks and events are enough to draw any moment.

Rules:

- **Public only.** It is written from the public state (`pubOf`, `cleanEvent`), never from the DM's record. What was hidden at the time is not in it, also not afterwards. A test plays a scene with secrets and searches the record for them, as `tests/table-secrets.spec.mjs` does for the ops.
- **On each device, by itself.** Not an op and not in the snapshot sent to others: every device sees the same public state and writes its own. Who joins late has the account from then on; sending the earlier part along is a later step.
- **In IndexedDB** (database `mostlydoomed.chronicle`, a row under room and number), because localStorage is shared by everything and small. When it cannot be written the game goes on without it, and the page says so.
- **Bounded.** Measured at the fastest speed, where most happens: about 600 rows and 105 KB in 110 seconds, so some 3 MB an hour; at normal speed far less. A game keeps at most 24,000 rows. Past that the oldest walks go first, then the frames within a fight, steps, other lines of the log and the remaining frames; chapters and story stay.
- **Saved games** keep theirs on the device; deleting a game deletes it, and a new game at the same table starts a new one. A game saved to a file carries it; loaded elsewhere it is taken over unless that device has the longer account of the same game. Deleting one copy of a game leaves the story while another copy is there.

## One account, four depths

The depth is a slider with four stops. Each stop adds rows between the ones already there; none ever replaces another, and the place in the account is kept when the depth changes.

| Depth | Shows |
| --- | --- |
| 1 Story | the diary on its scroll (below). Counted in lines of the log: milestones only: chapters, story rows, real deaths and returns to life, levels, new heroes, choices of the campaign (MD-268: not who is down, dying or awake again) |
| 2 Scenes | + one line per fight ("Beat 4 goblins in 5 rounds; Thorn went down"), rests, finds, people met, votes |
| 3 Turns | + every event of the log |
| 4 Detail | + rolls and each step |

A single row can be opened further on the spot, without changing the depth of the rest.

### The scroll (MD-279)

The owner chose look A2: a parchment in the dark frame, names in an ink wash, a line of places, fights and finds under each day, clues under a seal, the outcome of a fight before its details, and "we" as the voice.

- `src/table/diary.js` is pure: rows in, blocks out (day, paragraph, clue, fight, death, what was known before). Every sentence carries the number of its row, so the map beside it, the bookmark and playing work as on the log. The wording varies by the row's number, never by chance: a page drawn again reads the same.
- Told: places (those where nothing happened in one sentence together), who was met, who felled the most, how the fight ended, clues, ends, deaths, levels, people freed or joined, quests, chests, trade, traps, long rests. Left to the log: spells, doors, searches of bodies, walks.
- A day runs from 5 in the morning, its night from 6 in the evening.
- `src/table/scroll.js` draws a block. Its two typefaces are fetched only when the scroll is opened.
- The scroll is always what opens first. **Log** leads to the depths 2 to 4 with their filters, and remembers the last one.

**Filters** go across the depths: story, fights, one character, loot, people, places. A filter dims nothing: it leaves out the rest, and says how many rows it leaves out.

## Where it opens: the bookmark (MD-284)

Owner, 2027-01-01: start at the beginning and scroll down; the furthest line read is the bookmark for next time; it can be placed by hand, and then it does not move.

- Kept on the device for each game (`md.table.bookmark.<room>`: the row, and whether it was placed by hand); a saved game carries it.
- Read = the line in the middle of the page (the last one at the very end), once the page has stood still for 0.7 s. Opening there gives the same view again.
- Only reading on counts. After a jump (a line of the log, Latest, a place on the map, a filter) nothing moves it until the page is back at the bookmark. A filtered story does not move it either.
- Another filter stays at the same time in the story. A story from a file starts at its beginning and has no bookmark.

## The map beside it

Phone: the account below, a map above it that folds away. Desktop: side by side. The two are linked:

- Scrolling the account moves the map to that moment: the place as it was seen then, tokens where they stood, whoever was down in grey (MD-260).
- It is drawn in the light and the weather the party had there (MD-286): each picture keeps the hour and the weather, and a new one is taken when they change. A story from before that reads them from the name of the place and from the clock.
- The line that counts is marked. The mark goes down the page as one scrolls, so the first and the last line are both reached; a tapped line holds it until the next scroll.
- Tapping a token leaves only the lines about it; tapping the ground brings the rest back.
- Who does something to whom is ringed and joined by an arrow; a walk is drawn as a line.
- **World** shows the world from above in the same box, with the places reached by then and the way between them; tapping a slab goes to its chapter.
- **Play** runs from the current row on, at three speeds, with the walks and strikes of the board (the sums of walk.js; motion.js itself belongs to the live board). Pictures, steps of the log and what was taken back pass unseen; over the world only the places count. A scroll, a tapped line or the end stops it.

## The world from above

Zooming out past the edge of a place shows the world in an isometric view: each place a small slab with its own floor plan as far as seen, floors stacked by depth, ways between them. The party's path is one line through it in the order they went, growing as the account is scrolled; places not yet reached at that moment are not drawn. Marks for deaths, finds and story notes. Tapping a slab goes to the chapter; a place visited three times offers three.

This is what the compass opens. Everything the flat map can do (floors, names of ways, going back to a place) has to work here too before it becomes the first choice; the flat map stays one tap away.

Drawn from `g.world.places`, whose spots are already 3D (`at: [x, y, z]`): each slab is a button laid on the slant, the lines are SVG. No 3D library. The party's way is a thin line between two places, two side by side when they went there twice and three when more often, brightest where they went last, and it runs behind the slabs (MD-271: a line for each trip, drawn over them, hid the map). The path that grows with the account is drawn beside the timeline (momentpane.js), not here.

## Playtests

The long unattended games write the same record. That gives:

- a game that stalled can be opened in the chronicle at the row where it stopped, instead of reading dumps;
- a record exported to a file opens on any device, so a bug report can carry one, if the person agrees (it holds character names);
- the old replay page is no longer needed for the table.

It is an account, not a re-run: it does not promise to compute the same game again from the same dice.

## Order of work

1. The record, with sizes measured in a long game, and the test for secrets.
2. The timeline behind the book button, with depths and filters, in place of the Journal page; the running log reads the record. The Journal page is gone: its two DM lists are the page Stories to come (src/table/storypane.js), what is open about a story is the last line of the account.
3. The world from above behind the compass, with the path; the flat map as the alternative.
4. The map of the moment beside the timeline, linked both ways.
5. Play; export and import; long games write it.

Steps 1 and 2 come before more of the 2.0 story work: facts and carriers (MD-244) then show up in the account from the day they exist, and games played from now on are worth reading later.

## As a file

`mostly-doomed-story`: the rows and the places of the world as everybody at the table sees them. It can be read on any device from the end of the account ("Read one from a file"); it is only shown, never mixed with the game on the table. The file of a saved game can be read the same way. A file comes from anywhere, so each row is built anew from checked parts and what is not right is left out. Names of characters are in it; the page says so.

## Open, with what I would do

| Question | Recommendation |
| --- | --- |
| Who may see all of it? | Everybody at the table; it holds only what was public |
| Name in the menu | "The story so far" |
| From the log to the account | A tap on a line of the log opens the timeline at that row |
| Games already running | Begin where they are, with a first row that says so |
| Your own finished games | Kept until deleted, with the score sheet as the last page |
