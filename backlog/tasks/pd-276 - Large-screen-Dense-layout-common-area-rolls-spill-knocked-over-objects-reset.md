---
id: PD-276
title: >-
  Large screen: Dense layout (common area, rolls spill, knocked-over objects
  reset)
status: To Do
assignee: []
created_date: '2026-12-12T22:33:00Z'
labels:
  - v5.0
  - game-table
  - large-screen
  - v5.x
milestone: m-3
dependencies:
  - PD-273
  - PD-274
ordinal: 479000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One common area. Each player's roll starts from their portion of the table edge and may travel and spill over the shared middle under normal physics. Anything a roll knocks over (models, terrain, other dice) is picked up, righted and set back down after the roll settles, the same as bumped dice on a reroll today. Needs: shared physics ordering for overlapping rolls (see replayable rolls PD-273), a home position and facing for every placed object in shared state (PD-274), dice from different players not stacking into one result, and a clear rule for dice that finish in the common area (which player they belong to). Reuse the existing bumped-dice reroll handling.
<!-- SECTION:DESCRIPTION:END -->
