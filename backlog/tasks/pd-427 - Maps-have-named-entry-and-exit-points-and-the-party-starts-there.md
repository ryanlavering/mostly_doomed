---
id: PD-427
title: Maps have named entry and exit points, and the party starts there
status: Review Complete
assignee: []
created_date: '2026-12-22T23:55:00Z'
updated_date: '2026-12-23T11:03:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 728000
---

## Description

Owner, 2026-12-22: "Map editor and sample maps need a defined "entry" point, or several points of entry/exit. The party starts at these, not randomly in the room."

### Today
- Each sample has one `start` (src/map/samples.js). It is used when the party moves on from another map (enterMap, encpane.js:91) and for what is lit first (useSample, mappane.js), but it is not kept in the map record.
- "Place party" (encpane.js:123) calls `entrySpots` (scene.js:83): the first open squares from the top left, whatever the start is, so perhaps in the dark. That is the "random" the owner sees.
- Maps made in the editor have no start at all.

### Proposal
1. The map record gets `entries: [{ x, y, name }]` (up to 8; plain open squares), private to the DM like secrets. Old maps and saved maps without it work as now. It travels wherever the record does: saved maps, snapshots, DM handover, editor undo (compare `lockPart`).
2. Samples: `start` becomes the first entry; give each its real ways in and out (tavern: front door and kitchen; crossroads: the four roads; bridge: both banks; ...).
3. Editor: a tool "Entry / exit" beside Door. Tap an open square to add one, tap it again to rename or remove it. The DM sees a numbered marker; players see none.
4. Place party uses the chosen entry: the squares nearest to it by walking (`startSpots`). With several, "Party enters at" picks one, the first by default; what is lit starts there too. A character already placed stays.
5. Monsters and rewards of "Populate" keep away from the entry, as they now do from the party.
6. Moving on: when a character stands on an entry in free movement, the DM is offered "Leave by the north road" with the list of saved maps and the entry to arrive at. Links between two maps' entries kept in the record are a later step.
7. No entry on the map: say so in the scene checklist ("No entry set: the party starts at the top left"), do not block.

### Order
Steps 1, 2 and 4 cure what the owner saw; 3 next; 5 to 7 after that.

### Tests
Pure: the party lands around the entry, never in the dark or behind a wall; the record keeps entries through save, snapshot and handover. UI: Use sample, Place party, everybody near the start; add and remove an entry in the editor; players' state never holds the entries.

### 2026-12-22: steps 1, 2 and 4 done
The map record keeps `entries` (src/map/entries.js); samples list their real ways in; Place party gathers around the first, or the one picked in "Party enters at", and lights it. Players never get them. Test: tests/map-entries.spec.mjs. Left: 3 (editor tool), 5 to 7.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-entries.
