---
id: MD-157
title: 'The menu keeps its place, can pause the game, and is tidied; sound has mute and a volume'
status: Done
assignee: []
created_date: '2026-12-29T03:00:00Z'
labels:
  - menu
  - phone
dependencies: []
priority: high
ordinal: 157000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "Menus shouldn't lose their scroll position due to background actions of bots. We should have an option for auto-pause in menus (default off). Let's organize the random menu entries at bottom into their own sub menu or relevant existing ones. Sound should have mute toggle and volume, not three-toggle."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Scroll: a sheet remembers where the reader put it, through redraws and on the way back from a sheet opened from it. While a finger is on it, or it still glides, its contents are left alone (at most 4 seconds). The jump itself was not seen in Chromium, only the lost place on the way back; an iPhone has to show whether it is gone.
- Settings > This device: mute and volume, what the tokens show, the dice, and "Pause the game while a menu is open" (DM, off at first). It resumes only what it paused itself.
- Menu: Party, New scene, Story (What happened, World map, Journal, What follows), Map and time, Ask or offer, People, Settings, Help (The Book, How to play, What you need to start). At the foot only New game and the way out.

Tests: tests/table-menu.spec.mjs, tests/table-sound.spec.mjs.
<!-- SECTION:NOTES:END -->
