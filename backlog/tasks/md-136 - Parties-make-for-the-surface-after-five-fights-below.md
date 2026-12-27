---
id: MD-136
title: 'Parties make for the surface after five encounters below'
status: Done
assignee: []
created_date: '2026-12-27T08:30:00Z'
labels:
  - world
  - bots
dependencies: []
priority: high
ordinal: 136000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "I notice my parties ending up in endless mines. I want more surface, town and tower battles. Let's have a direction for our parties that they bias toward going up if they haven't been to the surface in 5 or more encounters (retracing cleared rooms that do not have new monsters does not count)."

Design notes (not started):

- Where: which ways out are worth taking is wantedSides in src/table/journey.js, picked by pickSide in onward.js; what may lie behind a way is src/map/world.js; what ways a kind of place has is src/map/gen.js.
- Count, kept with the world record (journey.js): new encounters since the party last stood on the surface. A place counts once when it is new, or again when new monsters moved in; walking back through a cleared one does not. Standing on the surface sets it to 0. An old saved world without the count starts at 0.
- From 5 on: a way up is wanted first (a known one, also a few rooms back; else an unexplored one marked up). A bias, not a rule: suggest 3 in 4, rising with each further encounter. An order from the player, a flight, a shop errand and a story goal come before it.
- Two things may both be needed: the choice of the way, and what lies behind it. A mine offers a ladder down, a side gallery and an air shaft up; a way up out of a mine should lead to the surface (or a cellar, a keep, a tower), not to another mine.
- First check, with rolled journeys by a script: how often a party is below for more than 5 places, and what share of places is mine, town, tower and open country. The same numbers afterwards show whether it helped.
- More town and tower fights in themselves: weigh the kinds in world.js and the first place of a new game; towers may need more floors (up as well as down).
- Needs one definition of "surface" per kind of place, so that a tower and a town count as above and a cellar does not.
- Nothing about it reaches players: which ways are up is already on the map, unseen ones stay hidden.
<!-- SECTION:DESCRIPTION:END -->

## Done (2026-12-27)

`beyond()` no longer makes a mine out of the way up from a mine; `below` in the world's record counts the encounters; `upward()` leads the party out from five on, 3 in 4, always from nine. Rolled journeys: places more than five below in a row 40% → 6%, longest stay 26 → 10, all places below ground 70% → 44%. A game already running starts its count at 0. Tests: `tests/world.spec.mjs`, `tests/table-journey.spec.mjs` (MD-136). Docs: docs/design/world.md.
