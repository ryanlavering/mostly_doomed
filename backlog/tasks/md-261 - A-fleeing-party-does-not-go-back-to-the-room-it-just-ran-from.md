---
id: MD-261
title: 'A fleeing party does not go back to the room it just ran from'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 261000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "Bots that flee and immediately encounter a new band of enemies that they want to flee from, should try not to return to the room they just left if there is another way out visible. If the only way back is to the room they just left, then they pick the room with enemies that appear to be smaller in number."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Another way out in sight is always taken first, however far (MD-246 only counted 80 ft extra). When every way leads back: the one with the fewest enemies seen there; and when those are no fewer than the ones here, bots by themselves stand and fight. A person with a vote is asked as before. What is counted is what the party saw. Tests: tests/table-flight.spec.mjs (MD-261), tests/table-journey.spec.mjs (MD-246).
<!-- SECTION:NOTES:END -->
