---
id: MD-239
title: 'Pits that drop the party some floors'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 239000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "pits (fall down N levels and crawl back up to surface, etc.)"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
For version 2.0, with quests (owner, 2026-12-31).
Plan: Dexterity save for whoever steps on it, falling damage by the floors; the others climb down after them; the next place lies N floors down (src/map/world.js), and the party makes for the surface.

Built 2027-01-01: a covered pit, or rotten boards in a house. Dexterity save; who fails falls one to three floors (by level), 1d6 a floor; the others climb down after, without a rest, and in Full auto the party makes for the surface. House rule "Traps": on, bells (no pits), off. Tests: tests/traps.spec.mjs; two unattended games with a pit in every such place: three falls, no errors.
<!-- SECTION:NOTES:END -->
