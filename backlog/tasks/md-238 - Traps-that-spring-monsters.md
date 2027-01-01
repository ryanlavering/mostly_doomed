---
id: MD-238
title: 'Traps that spring monsters'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 238000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Traps: Sprung monsters, pits (…) maybe: Sometimes trigger one on one …"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
For version 2.0, with quests (owner, 2026-12-31).
Plan: a hidden trap on a square (DM record only); passive Perception, or a search, finds it; stepping on it calls monsters into the room within the budget of the party (as a mimic joins: src/table/chests.js).

Built 2027-01-01: one in four of the dark, old or wild places has a trap on the way to a way out. Passive Perception, a friend close by or a search finds it, and then it harms nobody; walked into, a bell rings and up to three monsters come into view. House rule "Traps". Tests: tests/traps.spec.mjs; two unattended games with a trap in every such place, no errors.
<!-- SECTION:NOTES:END -->
