---
id: MD-202
title: 'Rampage and Reckless buttons for a DM who plays monsters by hand'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - game
dependencies: []
priority: medium
ordinal: 202000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-189: bots play Rampage, a DM playing the gnoll had no button. The Reckless button of MD-189 was in the list of legal actions, but the screen draws that list only for heroes, so it never showed for monsters.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Both stand beside Attack (src/table/nowpane.js). `rampageOf` in src/table/botrun.js decides for bot and button alike. Tests: `tests/table-monster-hand.spec.mjs` (on the page), `tests/table-knacks.spec.mjs`.
<!-- SECTION:NOTES:END -->
