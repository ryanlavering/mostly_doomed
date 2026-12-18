---
id: PD-236
title: >-
  Export panel controls do not track the dice on the table (stale until hidden
  and shown)
status: Done
assignee: []
created_date: '2026-12-05T04:53:00Z'
labels:
  - v4.3
dependencies: []
ordinal: 442000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-04: the Export STL/3MF panel (src/export-ui.js) does not always follow what is on the table; die list, size field and placeholder stay at old values until the panel is hidden and shown again. Likely syncSize/die list only refresh on open: refresh on dice change (buildDice) and on current-die change. Add a regression test in tests/export-ui.spec.mjs. Deferred from the 4.3 release (not touched during the full test run).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-10: mountExportPanel now returns refresh(); main.js calls it after every buildDice, so an open panel re-reads the die list, size field and placeholder (the chosen die is kept when it still exists). Test: tests/export-ui.spec.mjs 'export panel follows a dice change while open'. Local commit, for 4.3.3.
<!-- SECTION:NOTES:END -->
