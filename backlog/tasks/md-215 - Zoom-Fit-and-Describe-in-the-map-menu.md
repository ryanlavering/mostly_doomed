---
id: MD-215
title: Zoom, Fit and Describe in the map menu
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 215000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30, of Zoom −, Zoom +, Fit and Describe: "These should be under the map portion of the menu."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
They stood in Settings. Now they are the first row of Map and time. Players had no such entry; theirs is called Map and holds only these. The buttons are 44 px high now (they were 40).
Tests: `tests/map-zoom.spec.mjs`, `tests/map-describe.spec.mjs`, `tests/play-flow.spec.mjs`.
<!-- SECTION:NOTES:END -->
