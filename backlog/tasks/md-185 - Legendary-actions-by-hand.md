---
id: MD-185
title: 'Legendary actions for a DM who plays the monsters by hand'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
  - dm
dependencies: []
priority: medium
ordinal: 185000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
With autopilot off nobody used a monster's legendary actions, and nothing said that it had any.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
As somebody's turn ends the DM is asked: a card names the monster, how many actions are left, and what reaches whom now (src/table/legendpane.js). Bots wait for the answer, a person's turn does not. Not now closes it until the next turn ends. Nothing is asked when nothing is in reach. The DM may use an area over the monster's own friends; autopilot does not. Tests: `tests/table-offturn.spec.mjs`, `tests/table-legend-ui.spec.mjs` (390 and 320 px).
<!-- SECTION:NOTES:END -->
