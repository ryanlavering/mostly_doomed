---
id: MD-137
title: 'Buttons on the map let the party show through'
status: Done
assignee: []
created_date: '2026-12-27T20:50:00Z'
labels:
  - ui
  - bug
dependencies: []
priority: high
ordinal: 137000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-27: "If the party is near the lower left of the map the view and orders buttons might overlap their view. The controls should go semitransparent when they're occluding the party's view to let the player see what's there."

The view, orders and world map buttons go to 30% while a character stands under one or within a square of it. They still work; with the list open they are solid. `src/table/seethrough.js`; test in `tests/table-orders.spec.mjs` (MD-137).
<!-- SECTION:DESCRIPTION:END -->
