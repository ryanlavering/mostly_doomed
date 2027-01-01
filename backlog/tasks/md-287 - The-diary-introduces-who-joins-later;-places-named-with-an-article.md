---
id: MD-287
title: 'The diary introduces who joins later; places named with an article'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 287000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in an unattended game of the first campaign: heroes who came to take the place of the dead turned up in the diary without a word, and a story map called "A market" gave "It began in A market" there and "walked into the a market" on the game-over page.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
`diary.js` tells a hero's arrival from the line of the log, or from being there; names that begin with an article are read like any other place, in the diary and in `epitaph.js`. Tests: diary.spec (MD-287), table-tally.spec.
<!-- SECTION:NOTES:END -->
