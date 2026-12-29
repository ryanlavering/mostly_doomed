---
id: MD-170
title: 'Hard rooms: more enemies, super loot, and the party asks: overwhelmed?'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - adventure
dependencies: []
priority: high
ordinal: 170000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Hard rooms, with more than usual enemies and super loot. Party in auto should get "overwhelmed?" Vote on whether to flee immediately or try their luck in battle."

In Full auto whoever watches has the last word, as in MD-169.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `src/table/hard.js`: after 3 fights, one new scene in eight, at least 3 fights apart; never with a boss, a villain or in a stop, nor in a place known already. House rule `hard` turns it off.
- Twice the usual budget (at most 1.5 budgets more), 5 to 10 enemies aimed for (`least`, `most` in `layScene` and `pickMonsters`); the prize is as good as a boss guards at double the danger, with a second of another kind beside it (`reward2`).
- `g/overwhelm` opens the vote of MD-53 with `flight.big` as the fight begins, before anybody moves. Bots count themselves two short. If they stay, the vote at half the party down still comes.
- That a room is a hard one stays on the DM's device until the fight there.
- Tests: `tests/table-hard.spec.mjs`.
<!-- SECTION:NOTES:END -->
