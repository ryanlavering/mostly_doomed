---
id: PD-458
title: Map edit mode with a toolbar and a palette
status: Needs Review
assignee: []
created_date: '2026-12-23T16:40:00Z'
updated_date: '2026-12-23T11:03:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 760000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage 1. Section 5 of the design: one way in (Menu, or today's Edit map button until the menu exists), Done the one way out; tools row, drawn palette, entry and exit tool, whole-map sheet, undo and redo for everything; play pauses and players get the changes at Done; no edit control outside the mode. Picks up PD-348.15 and step 3 of PD-427.

Design: `docs/design/table-panel-mobile.md` (PD-457; approved by the owner, 2026-12-23: "That preview looks great ... Make it so"). Size M.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Merged 2026-12-23. If the DM's phone goes away while editing in a running fight, the table stays paused until they return or someone takes over as DM. Fixed on the way: Describe's words vanished on any redraw.
<!-- SECTION:NOTES:END -->
