---
id: MD-273
title: 'Upstairs rooms stand on something'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - table
dependencies: []
priority: high
ordinal: 273000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2027-01-01: In towers and any upstairs place, unless there is a reason for the gap (sky bridge etc), there must be a logical room below down to ground level. Rooms upstairs should not be significantly larger than their downstairs.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
What stands upstairs, or can be walked to up there, decides what may come under it (needed() in src/map/world.js); a way up there that would end over a street is left out. A map upstairs is at most as big as the one under it, and one under a known floor at least as big. Floors nobody has seen yet show as dashed shapes on the world map. Places of games already under way stay as they are. Tests: tests/world.spec.mjs, tests/table-worldmap.spec.mjs (MD-273).
<!-- SECTION:NOTES:END -->
