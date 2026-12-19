---
id: PD-338
title: >-
  Map placement tools: place monsters, NPCs, party start, furniture, features,
  rewards, trees and items on the map (prepare the scenario ahead of time)
status: To Do
assignee: []
created_date: '2026-12-19T18:41:00Z'
updated_date: '2026-12-19T18:54:00Z'
labels:
  - dm-kit
  - v5.1
  - owner-feedback
dependencies: []
ordinal: 622000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner direction 2026-12-19. The DM prepares scenario, map, monsters and some NPCs ahead of time, and may place characters too; creating monsters in the initiative tracker at initiative time is the wrong moment (the tracker add stays for on-the-fly changes). So the map builder gets PLACEMENT tools alongside the paint tools: place furniture, features, rewards, monsters, NPCs, trees, items, etc. on the map. Also a party-start rule: by default everyone in the party starts just inside the door they enter through (DM marks the entry door/cells; one tap 'Place party at entry'), with manual placement of characters still allowed.

Design sketch (draft, to settle before building):
1. Layers. Paint layer = cell kinds (unchanged). New 'things' layer on the DM's local map record: {id, kind: monster|npc|pc|prop|feature|reward|item, x, y, sz, label, ref:{p,n} for pack monsters, glyph, note (DM only), secret, loot:[...], blocks:boolean}. Stored locally with the map (like staged tokens); players receive only a projection (allow-list; secret things and DM notes never leave the DM device; revealed things show label/glyph).
2. Monsters/NPCs placed ahead are PREPARED: they live with the map, not in initiative. 'Start encounter' (or reveal) adds them to the tracker with rolled initiative and links the token. Initiative-form add stays for mid-fight changes. Pick monsters with the Browse picker (PD-336); NPCs from the NPC generator (PD-329) or typed.
3. Props/features/trees/items: a small catalogue per theme (indoor: chest, table, bar, bed, bookshelf, hearth, stairs, statue; outdoor: tree, bush, boulder, grave, well, bridge, wagon). Drawn as simple glyphs on the canvas first (no art dependency). Optional 'blocks movement' or 'cover' flag writes the underlying cell kind so path and cover rules still work.
4. Rewards attach to things (a chest holds loot) or to defeated monsters (PD-330).
5. Party start: map stores entry cells/door; 'Place party at entry' puts characters in free cells just inside it, otherwise tap to place each.
6. UI: a 'Place' menu beside the Paint menu on a phone-sized toolbar: pick a category, pick an item, tap cells to drop; tap a thing to edit label/note/secret/delete; drag to move. Sample maps (PD-335) ship with their props and monsters pre-placed as the tutorial.
Related: PD-336, PD-335, PD-327 (generator output = the same things layer), PD-328, PD-329, PD-330, PD-331, PD-259.6, PD-142.14.21, PD-265 (hidden info).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner 2026-12-19: visibility is key. Sample maps start with unexplored areas hidden; DM 'auto unhide' by player line of sight (see the map visibility card).

Owner 2026-12-19: paint tools also need line/rectangle/ellipse shapes (see the map paint shapes card); placement could reuse the same drag shapes for rows of trees or furniture.
<!-- SECTION:NOTES:END -->
