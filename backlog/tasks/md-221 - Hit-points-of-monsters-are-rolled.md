---
id: MD-221
title: 'Hit points of monsters are rolled'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: high
ordinal: 221000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Do we always use stat block fixed amount for moster HP, or roll for it? I think we should default to picking mosters to battle by fixed HP, then roll for actual (making some fights easier and some harder)."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Until now always the fixed number. Now a 5e monster rolls its hit dice when it appears (scenes, a monster the DM puts on the map, mimics), 1 at least. Which monsters come is still decided before, by the fixed numbers. The rolled number is only on the DM device, like all HP of monsters. Monsters without hit dice in their record (second edition, own ones with a plain number) keep it. House rule `mhp`: the fixed number of the book.
Tests: `tests/table-newmon.spec.mjs`, `tests/table-populate.spec.mjs`, `tests/table-chests.spec.mjs`.
<!-- SECTION:NOTES:END -->
