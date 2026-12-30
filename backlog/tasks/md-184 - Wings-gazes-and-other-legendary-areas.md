---
id: MD-184
title: 'Wings, gazes and other legendary areas'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 184000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Family 7 of docs/design/monster-abilities.md: the legendary actions that make others save.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A dragon on autopilot beats its wings (two points) when two foes or more are near enough: a Dexterity save, or damage and prone. The same way: the lich's Disrupt Life and Frightening Gaze, the mummy lord's Blinding Dust and Blasphemous Word, the solar's Searing Burst and Blinding Gaze, the kraken's Lightning Storm. An area that strikes everybody is not used when it would catch a friend or somebody who is down. New: a condition may last until the end of the next turn of its bearer or of whoever did it (`lasts`). Left: the dragon's flight after the wings, teleports, moves and spells as legendary actions, and a button for a DM who plays monsters by hand. Tests: `tests/table-offturn.spec.mjs`.
<!-- SECTION:NOTES:END -->
