---
id: MD-182
title: 'Legendary attacks'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 182000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Family 7 of docs/design/monster-abilities.md: legendary actions (30 monsters in the book).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
At the end of the turn of somebody else a legendary monster on autopilot strikes with the attack its legendary actions give it (a dragon with its tail), three points between two of its own turns, one a turn end (`g/legend`, `enc.leg`). It strikes whoever just had their turn, or else the nearest in reach. 29 of the 30; the solar has no attack among them. Left: wing attacks, teleports, gazes, the lich's Disrupt Life, moves, spells as legendary actions, and a button for a DM who plays monsters by hand. Tests: `tests/table-offturn.spec.mjs`.
<!-- SECTION:NOTES:END -->
