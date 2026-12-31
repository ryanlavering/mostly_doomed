---
id: MD-246
title: 'A fleeing party ran back and forth between two rooms full of enemies'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 246000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in a long unattended game (seed 106). The party fled a street market by the nearest way out, which was the door it had just come in by, into the arms of the enemies it had run from a moment before, and back again.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A side that leads back to enemies the party ran from counts as 80 ft further away for each voter, so it is taken only when nothing else is near. When the party does go back, the enemies that stood within 8 steps of that door have moved further in. Tests: tests/table-flight.spec.mjs (nearest way), tests/table-journey.spec.mjs (MD-246).
<!-- SECTION:NOTES:END -->
