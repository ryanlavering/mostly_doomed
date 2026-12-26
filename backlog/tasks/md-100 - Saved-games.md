---
id: MD-100
title: 'Saved games'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "Do we have a way to save/load games?" and "Yes, add the Saved games list".
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A list on the start screen. New game and loading put the game that is running aside instead of ending it; a saved game can go to a file and come back from one. Records are in IndexedDB (localStorage holds about ten games at most). Temporary heroes go with their game; your own characters stay as they are now, so no progress is lost.

Tested: tests/saves.spec.mjs (a game put aside, both played on, to a file and back, deleted; 320 and 390 px), tests/play-flow.spec.mjs. Records are in IndexedDB. Temporary heroes travel with their game; your own characters stay as they are now.
<!-- SECTION:NOTES:END -->
