---
id: PD-322
title: >-
  Spell list: level-up lines (new book spells, swap a known spell, prepared
  count)
status: Review Complete
assignee: []
created_date: '2026-12-17T05:47:00Z'
updated_date: '2026-12-18T05:08:00Z'
labels:
  - v5.0
dependencies: []
ordinal: 607000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up to PD-320 (owner 2026-12-16). On level-up show: Wizard +2 book spells; Bard/Sorcerer/Ranger/Warlock swap one known spell as one action; prepared count now N. Warnings and prompts only, never blocks.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built 2026-12-18: levelSpellLines(ch) in characters.js (new cantrips, spells known and a swap prompt for known casters, prepared count, wizard +2 book spells, slot changes). Shown on the level-up screen (#chlvspells) and carried to the Spells tab after applying as a dismissible banner (#chlvbanner). Prompts only: nothing is added or removed for the player. Tests in tests/spell-tab.spec.mjs.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): spell-tab.
