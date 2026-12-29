---
id: MD-177
title: 'The map keeps its size when the turn changes'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 177000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "My map screen keeps jumping down a tile or so then sliding back up during a fight. Happens every time the turn changes."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Found with the log folded to one line: it came back for every turn of one's own hero and every question, so the map changed between 510 and 404 px, dropped by half of that at once and then slid to its new place. A folded log now stays folded for the whole fight; the buttons lie over the foot of the map. Watching bots only, no jump was seen in some 170 turns (several map sizes, moved by hand, zoomed). Test: `tests/table-watch.spec.mjs`.
<!-- SECTION:NOTES:END -->
