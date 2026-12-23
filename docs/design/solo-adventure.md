# Solo adventure: Just me, pick a party, roll the scene

Owner request, 2026-12-22 (cards PD-449 to PD-454). Goal: from "Just me" to a first turn in about a minute, with a different scene each time.

## What it is for (owner, 2026-12-22)

"It's kinda fun to watch the party fight, you can try to level up characters, and you can take over and micromanage when it's time."

- **Watch**: by default the party is played by bots, in fights and in exploring. The person needs to tap nothing between Begin and the end, except to pause. In solo play a ruling that would stop the game for the DM (PD-447) needs an answer the app can give by itself, or watching stalls: looks and searches get a standard check, and a captive is freed by whoever reaches it.
- **Take over**: one tap on a character, or on the strip while its turn is coming, makes it the person's; one tap gives it back. "Take the whole party" does it for all. It takes effect at that character's next step, never halfway through a roll.
- **Level up**: XP is kept between adventures. The survivors card shows each one's XP and who can level up, with a button to the level-up screen. The next scene is sized to the new levels, so the run gets harder by itself.
- A run is remembered: adventures survived, for the bag's character card.

## The path

1. **Just me** starts the table and goes straight to "Who is going?".
2. **Who is going?** Characters from the bag (living ones), and "Add a stranger" for temporary ones. A stranger is a random character with starting gear, marked temporary. "Fill the party to 4" does it in one tap. Bots play them all unless the person says otherwise.
3. **Roll the scene.** One row per characteristic, each with its die. "Roll all", or roll one row; a row can be rolled again, or picked by hand. The name shows beside the number: `d12: 4 · Warehouse`.
4. **The scene card**: "A warehouse in the evening, in thick fog. Something is guarding a strongbox." Then **Begin** builds the map, hides monsters and reward, places the party at an entry point and starts free movement.
5. **Afterwards**: the survivors card. Each temporary character still alive is ticked to stay in the bag. The dead go, with a line in the log. "Next adventure" goes back to step 3 with the same party.

## Scene tables

| Characteristic | Die | Examples | What it changes |
|---|---|---|---|
| Place | d12 | warehouse, tavern, street market, sewer, crypt, cave, mine, forest, desert, swamp, coast, ruined keep | the map's builder, its ground and cover, which monsters fit |
| Layout | d6 | one big space, two halves, ring, maze of rooms, long passage, split by water or a chasm | the builder's shape |
| Time | d6 | dawn, noon, afternoon, evening, night, moonless night | tint; how far one sees outdoors |
| Weather | d8 | clear, clear, wind, rain, storm, fog, thick fog, heat or snow by place | tint; how far one sees; indoors only a line of text |
| Trouble | d8 | ambush, guards, nest, captive held, race for the prize, wounded survivor, two groups, quiet (nothing at first) | how monsters, captive and reward are set |
| Prize | d6 | from the reward table | the reward |

- Sight is the one rule weather and time touch at first: `visibleCells` already takes a radius. Both sides see equally far. Darkvision, torches and disadvantage for dim light come later, if wanted.
- Tables are plain data (`src/map/scenetables.js`), so more entries need no code, and the group's own tables can follow.
- The rolls can be thrown as real dice on the mat (as the bots' dice are), or be instant.

## Map generator

- Pure: `generate({place, layout, w, h, seed}) -> {w, h, cells, entries, secret, label, seed}` in `src/map/gen.js`. It gives the same record as a sample map, so saving, fog, entries and editing work unchanged.
- Three builders: rooms and doors (buildings, crypts), caves (cellular automaton), open ground (scattered cover, water, a road). A place is a builder plus settings.
- Promises, tested over some hundreds of seeds for every place: every floor square can be reached from the entry (through doors); there is an entry on the edge with room for six; room for the monsters at least 6 squares from it; at least some cover.
- The seed is kept and shown, so a good map can be made again. "Save map" keeps it.

## Built maps

From 6 to about 18, in categories: Town, Dungeon, Underground, Wilderness, Water, Strange places. The Place row may land on a built map of that kind about one time in three, which gives the familiar places. A built map is never changed by a roll; only time, weather, trouble and prize are.

## DM map view (unrelated to the path)

- **Layers**: monsters, characters, hidden things (staged monsters, secret doors, traps of the map), rewards and captives, fog and sight, HP bars and halos, grid, names of entries. Kept on the device; a layer that is off changes nothing for the players. There are no light sources on maps yet: the "light" layer is the sight wash and the time tint until there are.
- **Player view**: a switch that draws the board as a chosen player, or as the whole party. It must run the players' own drawing path on the published map with `isDM = false`, never a second imitation, so that it shows what is really sent. While it is on, a coloured frame says "What Thorn sees" and editing is off.

## Order

1. PD-449 generator, with its tests.
2. PD-450 scene tables and the "Roll the scene" card.
3. PD-451 party step, temporary characters, survivors.
4. PD-452 the short path from Just me, and Next adventure.
5. PD-453 more built maps.
6. PD-454 DM layers and player view (independent; can go at any time).
