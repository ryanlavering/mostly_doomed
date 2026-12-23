---
id: PD-426
title: 'Owner testing: a new character is missing at the table, Sharing folds, the pane has a fixed width'
status: Review Complete
assignee: []
created_date: '2026-12-22T23:45:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 727000
---

## Description

Owner, 2026-12-22: "Add new character goes to bag, and I can create them, but there's no way to add them to the campaign. (...) When I do random I suddenly see all." "Sharing: Ticking offer shouldn't collapse." "desktop: Table pane needs to be resizable horizontally." And P17-4: hide the DC of monster saves.

- The table was not redrawn when it came back after New character (Random did redraw it): it now redraws each time it opens.
- Sharing remembers that it is open, as "Add from my bag" does.
- From 841 px the left edge of the pane drags (arrow keys too); the width is kept on the device, a double click resets it, the map is fitted to it.
- The save card and the event line give the DC of a monster's save to nobody but the DM (card only).

Tests: tests/table-bots-ui.spec.mjs, tests/table-monster-riders.spec.mjs.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-bots-ui, table-monster-riders.
