---
id: MD-269
title: 'Send the party to a place on the world map'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - world
dependencies: []
priority: high
ordinal: 269000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: I should be able to tell the party to navigate to a place on the map.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
World map, tap a place, Go here. g/order place/came in src/table/orders.js; wayTo in journey.js; tickOnward walks it a place at a time over ways already walked; fights come first; the order holds until there, lost or taken back. Only where the table runs itself. Tests: tests/table-orders.spec.mjs, tests/table-journey.spec.mjs.
<!-- SECTION:NOTES:END -->
