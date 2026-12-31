---
id: MD-237
title: 'Keys, and locks with a level'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 237000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Do we have locks, keys and lock picking anywhere in our mechanics? I would like that. Keys would go to doors within some XYZ taxi radius, based on key level. Lock level maps to its skill DC."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Today: locked doors, a DC per map or per door, picking (g/dreq unlock, src/table/locks.js), harder after a failed try; no keys. Plan: a lock has a level 1 to 5 (DC 10, 13, 16, 19, 22; the DM can still set a DC by hand). A key has a level and the spot of the world where it was found; it opens every lock within that many steps, |dx|+|dy|+|dz| over the places of src/map/world.js: level 1 = this place, 2 = one step, 3 = two steps, 4 = four, 5 = eight. Keys are found in chests, on bodies and from people; whoever has one opens the door without a roll; bots try a key before picking.

Built as planned, in src/table/keys.js (house rule `keys`). The ring belongs to the party (`g.keys`, absent until there is a key). A key works without a roll and without the action. Half the scenes with a locked door hold a key, never behind that door; one in eight of the others holds one that reaches further. Keys lie in the open or come off a body (iron); none from people yet. Tests: tests/table-keys.spec.mjs, one of them in Full auto. D406.
<!-- SECTION:NOTES:END -->
