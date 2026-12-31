---
id: MD-124
title: 'A guide to the game, for players and DMs'
status: Done
assignee: []
created_date: '2026-12-27T02:30:00Z'
labels:
  - docs
dependencies:
  - MD-123
ordinal: 124000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: full docs for the UI, and moderately full docs of play for a new to intermediate player, with links to the D&D and Pathfinder rules; a walk-through of a Full auto scene and of a manual one with some automation, for DM and player; one representative round with spells and saves.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
`src/guide/index.html` with its pictures, shown in the game by `src/game/guide.js`: "How to play" on the start screen and in the menu. The site has it at `/guide/` too, an address that outlives a build. The example round (Burning Hands, a ghoul, Turn Undead, an opportunity attack) was played at a table of two phones; one attack was taken back until it hit.

Tests: `tests/guide.spec.mjs` (every house rule with its choices is in the guide, pictures, links, three widths), `tests/pages-build.spec.mjs`. A new or reworded house rule must be put in the guide as well.

For the owner: does it read right, and is anything missing? It names and links D&D and Pathfinder, as asked, and says that the second-edition rules cannot be chosen yet.

Owner, 2026-12-31 (1.0 review): it reads right and its length is right.
<!-- SECTION:NOTES:END -->
