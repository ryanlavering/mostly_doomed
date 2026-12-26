---
id: MD-93
title: 'A way to a place they have been to has its name in the Party view'
status: Done
assignee: []
created_date: '2026-12-26T07:00:00Z'
labels:
  - playtest
dependencies:
  - MD-82
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "In party mode, map exit names may be shown once their destination has been visited (so the way back would always be named)".
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The way's own name (as the DM sees it), sent to players with the mark once the place past it has been visited. src/table/journey.js nameKnown, called from tickWorld; src/map/entries.js (`known`, seenWays); tests/table-journey.spec.mjs, tests/map-entries.spec.mjs.

Tested: tests/map-entries.spec.mjs, table-journey.spec.mjs
<!-- SECTION:NOTES:END -->
