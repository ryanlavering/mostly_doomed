# One world: maps that flow into one another, and the world map (MD-5, MD-30)

Owner, 2026-12-24: "I'd like MD-5 and a world map viewer with it." The rule above all others (2026-12-23): "The main point is that it makes sense." Cards: MD-5 (journey), MD-30 (world map), MD-31 (old places fill up again; later).

## The model (built: `src/map/world.js`, `tests/world.spec.mjs`)

- Every place has a spot `[x, y, z]` on a large grid; z 0 is the ground. A way east from `[0,0,0]` leads to `[1,0,0]`, stairs down to `[0,0,-1]`. **Where a way leads is not stored**: it is what lies there.
- Nothing there: `beyond()` lists the places that make sense past that kind of way, and one is rolled. Something there: the two are joined whatever they are ("It just becomes canon in that game"), and `openWay()` gives the old map a way on that side when it has none.
- Each place keeps its **land** (town, forest, desert, swamp, coast), underground too: who goes down in a desert comes up in a desert, and there is no sewer under it.
- The DM may pick any place by hand. One that no way leads to is a journey: `farSpot()`, apart from the rest.
- New places not on the die: `cellar` and `upper-floor` (like Morning in the time table).

## Where things live

| What | Where | Who sees it |
|---|---|---|
| The world: nodes, ways, each place as it was left | `md.table.world.<room>` on the device that runs the table; goes along in a DM handover | that device |
| The world map: shape as seen, ways whose square was seen | `g.world = {here, places: {id: publicPlace}}`, op `g/world`, one place at a time, on leaving and on arriving | everybody |

`publicPlace()` is made from the **published** map, never from the DM's record. A way nobody has seen is not in it, one on a secret square neither, and what the DM calls a way is told only once it has been taken. The last 60 places keep their picture and name; the older ones stay as what they were, where, and their ways (MD-280). A new game starts an empty one; going back in time leaves it. No way leads above floor 2 or below floor -4.

## A place as it was left

On leaving, the DM's record of the map (doors, light, secrets, hidden monsters and loot, locks) is kept with:
- monsters still alive on the board: back among the hidden ones where they stood, with their tracker rows (their HP), so they are seen again only when somebody looks;
- loot in the open: back among the hidden loot, the same way;
- bodies, searched or not: put back by the DM's device (needs an op).

Coming back does not populate the place, gives no rest unless somebody is spent, and in Full auto a place with nothing left counts as quiet at once, so the party passes through.

## Which way

- **Full auto**: a way in this place that nobody has taken, else `toUnknown()`: back through known places to the nearest one that has such a way. Outdoors the edge of the map is always a way.
- **Big moments**: the question names the ways: "North road: unknown", "Stairs down: Crypt (you were there)", and Keep exploring.
- **The scene card**: a row "Way on" with the known ways and "A journey, anywhere". The place roll picks among `beyond()`; a place picked by hand is always allowed. A way to a known place shows that place, and Begin goes there.

## Not for ever underground (MD-136)

Owner, 2026-12-27: "I notice my parties ending up in endless mines. I want more surface, town and tower battles. (…) bias toward going up if they haven't been to the surface in 5 or more encounters (retracing cleared rooms that do not have new monsters does not count)."

- **The surface** (`isSurface()`): open country, streets, houses and their upper floors, keeps and towers. Below: cave, mine, crypt, sewer, cellar, also a mine entered on level ground.
- `below` in the world's record counts new places below, and old ones where new monsters moved in. The surface sets it to 0. It stays on the DM's device.
- From 5 on, 3 times in 4 (always from 9 on), `upward()` picks the side: a known way up here, else back to the nearest place that has one or is on the surface, else a new way that does not go down. Orders, flight, the story and a shop errand come first; it goes only where nobody chose.
- `beyond()`: up out of a cave or mine on the ground is a keep on the hill (floor 1), no longer one more mine; the keep goes on along the hill and has towers. Up from the deep is a crypt, a cave or a cellar. Keeps are more frequent in open country.
- Measured with 400 rolled journeys of 25 new places: share of places more than five below in a row 40% before, 6% now; longest stay 26 before, 10 now; all places below ground 70% before, 44% now.

## Go deep, go to the surface; what it is worth (MD-138, MD-139)

- Orders between fights: "Go to the surface" and "Go deep". `g.orders.head` holds through fights and from place to place, until taken back or reached (the surface; the lowest floor). It replaces the party's own pull to the surface, comes before a shop errand, and nobody is asked where to go next. `upward()` and `downward()` pick the side; of the places that make sense past a way, those that fit the order come first.
- A way the party sees and cannot walk to is remembered (`shut`), or it would come back for it for ever.
- Every floor away from the ground, down or up: 15% more monsters' budget, 30% more treasure, and items as for a party one level higher. At the lowest floor (4 down) 1.6 and 2.2 times. House rule `depth`.

## The world map

Opens from a button on the map and from the menu, for everybody. Floors as tabs (Ground, Above, Below) only when there is more than one. Each place is a small picture of its map as far as seen, with its name; a line for each way taken; a stub with "?" for one seen and not taken; the party's place is marked. Drag and pinch; a tap on a place shows it large. "Here" brings the party's place back into view. 44 px targets, 320 px wide without a sideways scroll.

### After hundreds of places (MD-280)

Owner, 2027-01-01: "The world map should have everything in its history, but it's fine to draw generic blank tiles with no label for old generic rooms. (Significant story rooms always get "full" render.)"

- `g.world` forgets nothing (up to 2000 places). An old place is `lean()`: about 100 characters. What a game had lost already comes back from the DM's own record, 40 places to an op (`old`), only those the party has walked through, without names.
- A place of the story (a note was found there, or it is the start or goal of a quest) is drawn in full for ever: its picture and name come from the device's own chronicle, so nothing more is sent.
- Each level has a colour and lies straight under the one above. One is clear; the next one up is an outline that takes no taps, the next one down is dim, the rest are fainter or gone. Its button, a place picked there, or scrolling well away from the clear level changes it. Only classes change; nothing is drawn anew.
- A tile and its picture are kept from drawing to drawing. A change of the party's own map paints one tile.
- Wide screens: the map takes the main view and the column tells of the picked place, else of the one the party is in. Phones: the map fills the sheet and the place comes up under it.
- No `:has()` on `#tabledrawer`: it made the browser work out every style in the panel again at each change.

## Stages

1. The model and its test (done 2026-12-24).
2. Cellar and upper-floor maps; two to four ways on generated maps (done 2026-12-24).
3. The world on the DM's device: arriving, leaving, coming back as it was left; Full auto uses it (done 2026-12-24); in Big moments "Which way…" lists the ways the party can walk to.
4. The world map: `g.world` (`src/table/worldstate.js`), the viewer (`src/table/worldpane.js`), `tests/table-worldmap.spec.mjs` (done 2026-12-24).
5. The scene card's "Way on" row; the world goes to the next DM with the map (whispered: every place, the last 20 as they were left) (done 2026-12-24). Still to see on a real phone.
6. Old places fill up again (MD-31, done 2026-12-24). Owner: "Yes, quiet until a long rest, then half the time". A place where some of the old monsters are left gets no new ones. New monsters and treasure are one danger level lower (owner, 2026-12-24; below Easy: half of Easy; each prize has a lesser one, and bodies pay by the monster), without a captive. Both are hidden until somebody sees them; nothing tells the players that they are there. House rule: half the time, always, never.

## Quick trips (MD-270)
Owner, 2026-12-31: "If the party chooses to go to a spot on the map that is more than 3 rooms away they may choose to warp there. The chance of a wayward encounter along the way scales regularly with the number of intervening rooms, and the party might be pulled into a transit room if they find monsters."

- More than three places away, over ways they have walked: **Travel here** on the world map, or **Walk, place by place**. Bots do the same when they turn back a long way by themselves (to a shop, or to the nearest way nobody has taken).
- Each place between is passed in turn, with the same chance to meet somebody (1 in 10; house rule `trips`). Then they stand in that place, in an ambush. Enemies still standing in a place stop the trip there for sure. What they were told still holds: after the fight they go on.
- Pure part: `trip`, `tripRisk` in src/map/world.js; the walk out, the curtain and the arrival are those of any other way (onward.js, `beginNext(…, far)`).

## Upstairs (MD-273, MD-274)
Owner, 2027-01-01: "In towers and any upstairs place: unless there's a reason for the gap (sky bridge etc) there must be a logical room below down to ground level. Rooms upstairs shouldn't be significantly larger than their downstairs." And: "Buildings should be either towers (stack with few horizontal connectors) or palaces (lots of connectors)".

- `needed(w, at)`: a free spot under a floor somebody has seen, or under one a way up there leads to, can only become a house (in town), a keep (elsewhere) or the hill a keep stands on. `past()` offers nothing else, and no story map or quest is put there.
- `overNothing()`: a side upstairs with a street or a wood below it has no way out.
- `fitting()`: the map upstairs fits on the one below it, and the other way round when the upper one was seen first.
- `houseOf()`, `houseWays()`: each building is a tower (to floor 4, one floor in six with a bridge) or a palace (two floors up, three doors or more on a floor, at most five rooms there), the same on every floor. Only the DM's device knows.
- On the world map a floor nobody has seen yet, under one they have, is a dashed shape.
- Maps of games already under way are not changed; the rule holds for every new place in them.
- **Windows (MD-275).** Owner: "players that can fly or with rope may exit via upstairs windows; else no exit that way." A side upstairs over a place they know gets a way with `win: true`, which `past()` leads down to the ground there. `src/table/windows.js` says who can take it: one rope for all, or everybody flies. It is never marked as taken, so no trip or wish leads over it, and nobody climbs back in.
