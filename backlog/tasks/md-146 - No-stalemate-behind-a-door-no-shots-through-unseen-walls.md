---
id: MD-146
title: 'No stalemate behind a shut door, no shots through unseen walls, unseen foes move without a pause'
status: In Progress
assignee: []
created_date: '2026-12-28T20:00:00Z'
labels:
  - bots
  - rules
dependencies: []
priority: high
ordinal: 146000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "Party got stuck with two fighters running away because of damage and a monster that cannot navigate to them. Stalemate." "New fighter joined but was able to attack with arrows through walls. Arrows (and projectile spells) need line of sight." "Monsters can't necessarily open doors. Unseen monsters should move without stalling game (since that gives away info)." "Don't say it's an unseen monster's turn."

- **Line of sight** (`src/table/range.js`, for attacks, spells, healing and hiding alike): squares nobody has seen yet now stop a shot (they did not, so a newcomer in an unexplored room shot through its walls), and a shot needs a real straight line, from middle to middle or corner to corner. The old list of squares slipped past corners: about one in ten of the shots it allowed on a cluttered map. A line through an open door still counts.
- **Doors in a fight**: nobody opened any. Whoever can get at nobody now walks to the shut door on the way and opens it, then goes on with the turn (`doorWay` in `src/table/bots.js`). Characters do; monsters only with hands and a little wit (`opensDoors`: no oozes, beasts, plants, zombies). Locked doors hold.
- **Stalemate** (`src/table/standoff.js`, MD-73): in Full auto the foes already gave up when nobody could get at anybody, but only after 15 rounds of walking about, and a newcomer started the count again. Now 8 rounds of walking or 4 of nothing, whoever joins.
- **Unseen foes**: their turn passes at once, the top line shows the round and no name, and the notes about what they do are only for the DM's view.

Tests: table-stalemate, table-range, table-lurk.
<!-- SECTION:DESCRIPTION:END -->
