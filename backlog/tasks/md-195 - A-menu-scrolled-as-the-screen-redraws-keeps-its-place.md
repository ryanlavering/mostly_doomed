---
id: MD-195
title: 'A menu scrolled just as the screen redraws keeps its place'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
  - ui
dependencies: []
priority: high
ordinal: 195000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An open menu jumped back to where it was, or to its top, when the table changed in the same moment as the person scrolled. Found by a failing run on GitHub's slower machines.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The sheet's place was only noted when the browser reported the scroll, which it does a moment late; a redraw in between put the old place back. Every redraw now reads the place itself first (`noteSpot` in src/table/home.js). Test: `tests/table-stage-ui.spec.mjs`, "a state change keeps a sheet where the person scrolled it".
<!-- SECTION:NOTES:END -->
