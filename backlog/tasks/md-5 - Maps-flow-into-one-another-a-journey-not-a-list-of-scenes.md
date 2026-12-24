---
id: MD-5
title: 'Maps flow into one another: a journey, not a list of scenes'
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-24T20:01:00Z'
labels:
  - maps
dependencies:
  - MD-4
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23 (for a later iteration): "I would like encounter maps to flow into one another. If the party was just outside, they might encounter a cave, but they wouldn't encounter the inside of a tavern without first finding a street, and so on. Climbing up a ladder into a second story should lead down to the first floor before a forest, etc. Descending into a dungeon would need to climb up or exit a cave mouth before we see surface again."

The rule above all others (owner, 2026-12-23): "The main point is that it makes sense. A sewer can pop up in any building, but not a desert or river. A tavern doesn't have a cave upstairs."

So the way taken matters as much as the place: each place lists what can lie past each kind of way (side, up, down). For example:

| From | Off the side | Down | Up |
|---|---|---|---|
| Tavern, warehouse | street | cellar, sewer, crypt | upper floor of the same building |
| Upper floor | (none) | the floor below | another floor or the roof |
| Street, market | street, tavern, warehouse, road out of town | sewer | (none) |
| Sewer | sewer, crypt, cave | deeper sewer, crypt | street, or a building's cellar |
| Forest, desert, swamp, coast | the same or a neighbour that fits, a keep, a cave mouth | cave, crypt, mine; never a sewer | (none) |
| Cave, mine | cave, mine, or out into the open | deeper cave, crypt | the open country, or a cellar |
| Ruined keep | open country | dungeon, crypt, cave | tower |

One exception (owner, 2026-12-23): "that rule is allowed to be broken if the map grows into itself. It just becomes canon in that game." The table is asked only when a new map is made. When a way leads to a spot on the grid where a map already lies, the two are joined, whatever they are: that tavern does have a cave behind it now, and it stays so for the rest of that game.

A test walks thousands of random journeys: every newly made map follows the table, every step outside it leads onto a map that was already there, the join holds from both sides, and no place has nowhere to go.

What it needs:
- For each place, the places its ways can lead to: outdoors to outdoors, a cave mouth, a street or a keep; a street to a tavern, a warehouse, a sewer or the open country; and so on. A tavern is only reached from a street.
- Where the party is: how many floors above or below the ground, and what lies at the surface. Up a ladder is an upper floor, whose only way on is down again (or a window). Down into a dungeon stays underground until a stair up or a cave mouth.
- The place row of the scene roll picks among the places the way taken can lead to. Everything else is rolled as now, and the DM can still pick any place.
- Going back returns to the same map as they left it (owner, 2026-12-23): what was seen, opened doors, bodies, loot left behind, monsters that were left alive.
- The maps are kept as one world from the start: each map has a place on a large grid and a floor, and each way joins two maps. So the overview (MD-30) and coming round onto an old map (MD-31) need no rebuild. A way that leads to a spot already on the grid opens onto the map that is there.
- The world is kept on the device that runs the table, like the DM's map record. Players are never sent maps, ways or monsters they have not seen. Size on a phone has to be measured.
- New small maps: an upper floor and a cellar.

Builds on MD-4, which gives each way a direction and matches the side of arrival.

In progress since 2026-12-24 with the world map (MD-30). Plan and stages: docs/design/world.md. Stage 1 (the model, world.spec) is in.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-24: stages 1-4 of docs/design/world.md built: 2-4 ways per map, places kept as left, Full auto walks to ways nobody has taken, Big moments asks which way, the world map (MD-30). Left: the scene card's Way on row, handing the world to another DM.

2026-12-24: stage 5 built: Way on row on the scene card, the world goes to the next DM. All five stages of docs/design/world.md are in. tests/table-journey.spec.mjs.
<!-- SECTION:NOTES:END -->
