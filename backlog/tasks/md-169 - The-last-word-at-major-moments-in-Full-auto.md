---
id: MD-169
title: 'The last word at major moments in Full auto'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 169000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "optional (default on) viewer tiebreak on major moments in full auto. Copy 10-second countdown "moving on" from get doomed (with pause). Example: Fight or flee."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Two moments so far: stand or flee, and a dead hero with a point left. The heroes vote first; then ten seconds for whoever watches, whose word counts whatever the votes were. The option that comes by itself carries the clock.
- Pause stops the clock until Go on or an answer. It also stands still while the game is paused or the page is hidden.
- Unanswered, a dead hero is left; the score sheet still brings them back. This replaces the endless wait of MD-168.
- The switch is under DM decisions in Settings, on by default, shown in Full auto. Off: Full auto asks nothing.
- A hero played by hand votes as before, and then there is no last word on top.
- For the next moments: src/table/tiebreak.js (`tieClock`, `tieLine`, `tieRow`).

Tests: tests/table-flight.spec.mjs, tests/deus.spec.mjs.
<!-- SECTION:NOTES:END -->
