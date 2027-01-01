# What a map looks like

Art is in `src/map/tiles.js` (walls, cover, large things), `src/map/floors.js` (what one walks on) and `src/map/art/cover.js` (written by `scripts/art/build-cover.py` from CC0 tiles, NOTICE.md).

## Floors (MD-276)
Owner, 2027-01-01: "additional room tile art/variation that varies based on the building/room type. Wood, brick, pavers and marble floors, different statues, etc." Picked from a picture with a quiet (A) and a clear (B) version of each:

| Floor | Where | Strength |
|---|---|---|
| boards | tavern, upper floor | B |
| brick | cellar, warehouse, sewer | halfway |
| pavers | street market | halfway |
| slabs, some cracked | crypt, ruined keep | A |
| marble, grey or cream | halls of keeps and upper floors | A |
| earth | cave, mine, desert, coast | A |
| grass | forest, swamp | B at night, much greener by day |

- **The map does not change with the time of day** (owner). There is one green; the light of the night (`TINT` in scenetables.js) makes it the dark one.
- The floor follows from the kind of place (`kit`, or `floor` in PLACES). Only marble is rolled, when the place joins the world, and kept in the map's `mood.floor`, which is public.
- Marble is mostly in palaces, but also in some towers and keeps: whether a building is a palace is not for players to read off the floor.
- Floors stay darker than walls, and tokens, doors and cover stay the brightest. `tests/floors.spec.mjs` holds them to it.

## Large things
Two by two squares. Each kind of place has its own statues, and marble halls have others again. Statues and sarcophagi block (MD-183).

## A place with more than one ground: the farm (MD-277)
Owner, 2027-01-01: "New map tile type to add: Farm. One or two small buildings (farmhouse, shed) or a barn, a garden or paddock with livestock. Grass and dirt ground covers."

- `src/map/farm.js` lays it out on open ground: the paddock or the garden first, then a house or a barn, perhaps a second building, then trodden paths between the doors and the gate.
- What one walks on is a second layer, `mood.lay`, coded like the cells of a map. `projectMap` blanks it where the players have not looked, and under walls.
- A fence is half cover that joins: one can climb over it, like a table. Rows of a garden are difficult ground.
- There is always livestock (`herdFor`): sheep, goats or a mule in the paddock, hens, a dog or a cat about the yard.
- It is not on the die for the place. Roads lead there from town, forest and coast, and it can be picked by hand.
