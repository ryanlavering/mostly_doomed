---
id: MD-285
title: 'Named foes of a story map fight like their kind'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 285000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in the long campaign games (MD-282): a foe with a name of its own had no stat block. Every look-up goes by the monster's name, so it had no attacks, no speed or senses of its kind, no loot and no XP; the open XP award then held the party for 20 s in every place until the next fight.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/kinds.js: g.saga.as = {name: kind}, set by the DM's device as a fight of a story map begins; the host's monsterInfo and saves, the rules' tables, loot and XP go through it. On one map a name stands for one kind. In Full auto an award with unknown XP gives what is known, or is dropped. Tests: story-maps.spec.mjs 'MD-285'.
<!-- SECTION:NOTES:END -->
