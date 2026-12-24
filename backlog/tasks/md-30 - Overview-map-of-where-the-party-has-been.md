---
id: MD-30
title: Overview map of where the party has been
status: Done
assignee: []
created_date: '2026-12-24T07:40:00Z'
updated_date: '2026-12-24T18:41:00Z'
labels:
  - maps
dependencies:
  - MD-5
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23 (later): "we can add an overview map that the players can review."

The maps visited and the ways between them, with floors above and below, and where the party is now. It shows only what the party has seen; a way not yet taken shows as leading somewhere unknown.

Taken up with MD-5: docs/design/world.md, stage 4.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-24 (g/world, src/table/worldstate.js, worldpane.js): compass button on the map and World map in the menu, for everybody. Held by tests/table-worldmap.spec.mjs.
<!-- SECTION:NOTES:END -->
