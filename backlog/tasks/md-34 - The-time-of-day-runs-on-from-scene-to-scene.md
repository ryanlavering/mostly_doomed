---
id: MD-34
title: 'The time of day runs on from scene to scene'
status: In Progress
assignee: []
created_date: '2026-12-24T08:30:00Z'
labels:
  - solo
dependencies:
  - MD-4
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "Time of day: We're doing it random now. For continuing adventures it should run based on start + actual game time. Long rests early in the night snap to dawn, even if that's over 8 hours away."

The first scene's time starts a clock (src/table/clock.js). Rounds, moves and rests move it, and the next scene takes its time from it. A time picked by hand sets the clock on to the next such time. Not yet: the light changing on a map while the party is still on it, and time for the road between two maps (MD-5).
<!-- SECTION:DESCRIPTION:END -->
