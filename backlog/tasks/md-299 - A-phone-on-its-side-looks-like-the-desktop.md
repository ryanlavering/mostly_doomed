---
id: MD-299
title: 'A phone on its side looks like the desktop'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - layout
dependencies: []
priority: high
ordinal: 299000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner: in landscape on a phone the map was a thin strip. Wanted: as on a desktop, the map on the left and the rest in a column beside it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done for screens at least 560 px wide and at most 500 px high. Test: tests/table-flight.spec.mjs (MD-169, turned on its side at 852x332 and 667x320). Decision D476.
<!-- SECTION:NOTES:END -->
