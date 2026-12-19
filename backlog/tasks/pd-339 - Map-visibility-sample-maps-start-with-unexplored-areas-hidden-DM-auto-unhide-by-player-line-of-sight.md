---
id: PD-339
title: >-
  Map visibility: sample maps start with unexplored areas hidden; DM 'auto
  unhide' by player line of sight
status: To Do
assignee: []
created_date: '2026-12-19T18:52:00Z'
labels:
  - dm-kit
  - v5.1
  - owner-feedback
dependencies: []
ordinal: 623000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-19. Visibility is key for maps, especially sample maps.
1. Sample maps (PD-335) ship with unexplored areas hidden (fog): only the entry room/area is revealed; the rest is revealed by the DM or by auto unhide. Today samples load fully revealed (unrevealed list empty).
2. DM 'auto unhide' mode: as player tokens move, reveal the cells in their line of sight, e.g. passing an open door or rounding an obstruction reveals what they can now see. Revealed cells stay revealed (explored memory); the DM can still hide or reveal by hand and can switch the mode off.
3. Open question from owner: should vision be 270 degrees biased to the direction of motion (so a token sees ahead and to the sides but not directly behind), or is that unnecessary? Recommendation: start with full 360 degrees from the token's cell (simple, predictable, no facing state), since cells behind are almost always already explored; revisit a facing cone only if playtests ask.
Design notes: needs computed line of sight (v5.2 design deliberately left LoS and computed cover out, with edge walls). Blocking = solid cells and closed or locked doors; open doors, half and 3/4 cover do not block (3/4 cover and trees decision to settle). Use a symmetric shadowcasting or Bresenham-sweep on the cell grid, pure and testable (src/map/los.js, no pretty_dice imports so it can move to game_table). Range limit from light level and darkvision later (ties to the map generator's lighting option, PD-327). Fog stays DM-local with the projection allow-list: only revealed cells reach players. Reveal ops republish the projection, so batch per move. Placed things (PD-338) and secret doors must respect it: a secret door reads as wall, hidden monsters stay hidden until their cell is revealed AND the DM unhides them. Related: PD-335, PD-338, PD-327, PD-259.6, PD-265.
<!-- SECTION:DESCRIPTION:END -->
