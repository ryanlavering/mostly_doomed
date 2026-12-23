---
id: PD-339
title: >-
  Map visibility: sample maps start with unexplored areas hidden; DM 'auto
  unhide' by player line of sight
status: Review Complete
assignee: []
created_date: '2026-12-19T18:52:00Z'
updated_date: '2026-12-22T22:05:00Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22. Line of sight (los.js), Populate scene starting dark and the dark way in to a next map were built before (PD-345, PD-348.13). Now also: Use sample map, and Move the party to a sample, start dark apart from what is seen from the map's way in, and turn on "Reveal the map by line of sight". A character the DM puts on a dark square lights up what it sees from there (it used to become a hidden token). Reveal all still shows everything, and the DM can switch reveal by sight off. Sight is 360 degrees, no facing, as recommended here. New blank maps and the DM's own saved maps are unchanged. Not built: light level and darkvision (PD-327). Spec map-sample-dark.
2026-12-22, later: a new map now opens zoomed to fit on the first draw (on a quiet player's phone the lit way in was off the screen). Played on two phones with four sample maps (run 25): no major; nothing was sent to the players early. GitHub's full suite is green for 2ba80fb.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-sample-dark.
