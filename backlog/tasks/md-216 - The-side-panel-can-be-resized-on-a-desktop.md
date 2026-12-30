---
id: MD-216
title: The side panel can be resized on a desktop
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 216000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "I'd like to be able to resize the side bar on desktop."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The line between the map and the side panel drags; arrow keys do the same, a double click goes back to 380 px. At least 320 px, and the map keeps 420 px. Kept on this device (`md.table.side`). The map fits itself again unless the person has zoomed it. The pane beside the dice had this already; the page of the game did not.
Test: `tests/play-look.spec.mjs`.
<!-- SECTION:NOTES:END -->
