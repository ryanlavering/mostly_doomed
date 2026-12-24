---
id: MD-14
title: Bots look for flanking positions
status: In Progress
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-24T22:18:00Z'
labels:
  - bots
dependencies: []
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Flanking is a house rule, off by default. With it on, bots get the bonus but do not walk to get it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
flankWay in src/table/bots.js: with the house rule on, the shortest walk within one move to the far side of a friend's foe, never leaving a foe's side on the way; of two foes in reach the flanked one is struck. Monsters do the same. table-bots.spec.
<!-- SECTION:NOTES:END -->
