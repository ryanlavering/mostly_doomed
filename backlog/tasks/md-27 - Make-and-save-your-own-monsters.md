---
id: MD-27
title: Make and save your own monsters
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T07:14:00Z'
labels:
  - monsters
dependencies: []
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-337.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Your monsters: start screen > About > Your monsters, or Make your own in the map editor's New monster list (placing, also into a running fight). Blank or copied from any monster; typical numbers per CR (own table in src/monsters.js); checked by field and read through normalizePack; edit, copy, delete with Undo; save to and add from a file. Kept as the user pack my-monsters, so placing, bots, XP and random scenes use them; a per-monster switch keeps one out of random scenes. Half-typed forms stay (md.monsterform). Those in the tracker go along with a DM hand-over. Traits are text for the DM only. Tests: tests/monsters.spec.mjs, tests/monsters-ui.spec.mjs.
<!-- SECTION:NOTES:END -->
