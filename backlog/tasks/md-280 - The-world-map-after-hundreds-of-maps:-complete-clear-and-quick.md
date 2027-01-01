---
id: MD-280
title: 'The world map after hundreds of maps: complete, clear and quick'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 280000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: the score card says 300 maps and 211 wins, but the world map does not show that; with many maps it gets slow and jumbled.

Owner, same day: handle several levels on top of each other better. Perhaps a colour for each level's tiles; perhaps the scroll position ghosts the upper levels when one looks at, say, Below 2. On desktop the world map belongs in the main view and the place picked in the side bar; something similar on a phone if it makes sense.

Owner, same day: "The world map should have everything in its history, but it's fine to draw generic blank tiles with no label for old generic rooms. (Significant story rooms always get "full" render.)"

Plan:
1. Nothing is forgotten: g.world keeps every place. Old generic ones shrink to a lean entry (where, kind, ways; no picture, no name); watch the size of snapshots and of the stored table. Places with a story note, a fact, a quest or a story map keep picture and name; the DM's device says which (public: it was found there).
2. Games that have forgotten already: the DM's own world record (md.table.world, nodes without a limit) fills g.world again, and pictures of story rooms come back from the key frames of the chronicle.
3. Quick: a picture is painted once per place and kept; a change of the party's own map repaints one tile, not all; trail and layout only when the world changes; tiles far outside the view are not drawn.
4. Levels: one colour for each level on slab, edge and level name (told apart by lightness too); levels drawn closer together; the level in the middle of the view is clear, those above it that cover it are faint outlines and do not catch taps. Buttons for the levels beside the map jump to one.
5. Desktop: the world map takes the main view, in the place of the table's map, and the picked place stands in the side bar; the way back always visible. Phone: the map fills the screen, the picked place comes up as a half sheet under it.
6. Time it with the owner's saved game (300 maps) before and after; else with a made-up world of 300 places. A picture to the owner before it lands.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Seen in the code, not measured yet: the score counts every place left, also the same one again; g.world keeps 200 places at most, the newest 60 with a picture (worldstate.js); the slanted map draws every slab and picture anew whenever the map of the place changes (drawIso in worldpane.js); floors are pushed down below each other, so a wide world gets very tall (isoLayout). The owner was asked for the saved game. The banner about unsent changes showed in Just me on the same picture: look at it too.

Done 2027-01-01 (D451, docs/design/world.md "After hundreds of places"). Measured with a made-up world of 300 places, before (200 kept) and after (300): opening 147 to about 120 ms of script on a phone-sized page, a change of the table with the map open about 50 to 23 ms. Most of that was `#tabledrawer:has([data-home])`, which made every change in the panel restyle all of it; now a class. Tests: tests/table-worldmap.spec.mjs. Not checked yet with the owner's own game of 300 maps, nor on a real phone.
<!-- SECTION:NOTES:END -->
