---
id: MD-45
title: >-
  Lost in the split: sheet undo, export and import, back to a half-made
  character
status: In Progress
assignee: []
created_date: '2026-12-24T15:30:00Z'
updated_date: '2026-12-24T21:48:00Z'
labels:
  - table
dependencies: []
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the repository split (docs/specs-dropped.md): no Undo for sheet rolls or casts; no character export or import; no monster pack import; no way to look at the map and come back to a half-typed character; with no map yet, a tracker row can only be shown or hidden from inside Roll the scene.

Done 2026-12-24: characters saved to a file and loaded back (My characters; backup.spec). Undo for sheet rolls and casts, on the result's card (sheet-undo.spec). Still open: back to a half-typed character, monster pack import, tracker rows without a map.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Half-typed forms come back (half-typed.spec), monster packs on the About screen (monster-pack.spec, docs/monster-packs.md). Tracker rows without a map cannot happen in this game.
<!-- SECTION:NOTES:END -->
