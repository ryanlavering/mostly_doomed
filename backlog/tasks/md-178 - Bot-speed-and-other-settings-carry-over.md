---
id: MD-178
title: 'Bot speed and other settings carry over to the next game'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - settings
dependencies: []
priority: high
ordinal: 178000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "Bot speed and some other settings related to the game in general should persist from game to game."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
`src/table/habits.js`: bot speed, who may move, and DM decisions of a game alone start a new game as they were last picked. A saved game keeps its own. "Get doomed already!" takes the speed but always runs in Full auto. House rules, danger, sound, dice and looks were kept already. Test: `tests/play-flow.spec.mjs`.
<!-- SECTION:NOTES:END -->
