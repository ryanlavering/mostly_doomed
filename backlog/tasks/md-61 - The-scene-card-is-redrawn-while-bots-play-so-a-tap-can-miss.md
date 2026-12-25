---
id: MD-61
title: The scene card is redrawn while bots play, so a tap can miss
status: Done
assignee: []
created_date: '2026-12-25T08:27:00Z'
updated_date: '2026-12-25T08:29:00Z'
labels:
  - ui
dependencies: []
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
At 320 px the card of the next scene is rebuilt on every change at the table. An element under the finger is replaced, so a tap can get lost, and tests see 'Element is not attached to the DOM' (deus, journey).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
No fault in the game: lib/game_table/src/ui.js holds every redraw between press and release. Proved by the test 'a slow press on the scene card lands…' in tests/deus.spec.mjs. Only tests that measure between two redraws were hit; they retry.
<!-- SECTION:NOTES:END -->
