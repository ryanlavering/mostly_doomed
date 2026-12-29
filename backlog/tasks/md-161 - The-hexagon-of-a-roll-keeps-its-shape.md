---
id: MD-161
title: The hexagon of a roll keeps its shape
status: Done
assignee: []
created_date: '2026-12-29T18:00:00Z'
labels:
  - bug
  - map
dependencies: []
priority: high
ordinal: 161000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "I sometimes see dice hex edges getting stretched horizontally now."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Since MD-159 the badges over the map lie inside the table, where the table library has a box of its own called `die`, at least 72 px wide. The roll badge had the same class name and came out 72 by 28 px. It has a name of its own now.
- The hexagon beside a line of the log was always a little too wide (30 by 24 px). It has the shape of the others now.

Tests: tests/table-house.spec.mjs.
<!-- SECTION:NOTES:END -->
