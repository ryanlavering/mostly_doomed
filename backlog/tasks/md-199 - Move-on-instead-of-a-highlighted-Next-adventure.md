---
id: MD-199
title: 'Move on, instead of a highlighted Next adventure'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 199000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: the button for a new encounter is highlighted, but it breaks continuity. "It shouldn't be the default and maybe shouldn't be there at all."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
After a fight the highlighted button, and the one in Wrap up, was "Next adventure": the scene tables, which start anywhere unless a way on is picked. Both are now "Move on": the party walks out by a way it knows and arrives in the place past it, as after the question in play (`moveOn` in src/table/onward.js). "Next adventure" is left only after a total defeat, not highlighted. "New scene" went from the menu to Map and time.
Tests: `tests/table-onward.spec.mjs` (MD-199), `tests/play-flow.spec.mjs`.
<!-- SECTION:NOTES:END -->
