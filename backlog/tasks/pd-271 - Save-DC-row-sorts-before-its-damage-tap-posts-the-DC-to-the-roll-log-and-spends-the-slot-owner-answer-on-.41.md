---
id: PD-271
title: >-
  Save DC row: sorts before its damage, tap posts the DC to the roll log and
  spends the slot (owner answer on .41)
status: Review Complete
assignee: []
created_date: '2026-12-12T22:27:00Z'
updated_date: '2026-12-12T23:30:00Z'
labels:
  - characters
dependencies: []
ordinal: 562000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-12 on card .41: option 2 with the DC sorting before the corresponding damage; a spell cast vs DC is like an attack vs AC, so the UI should be symmetric. The DC row now carries the cast (slot spend with Undo), has a Log button, and the save spell's damage row no longer spends a slot. Tests: tests/save-dc.spec.mjs, sheet-slots. Not playtested.
<!-- SECTION:DESCRIPTION:END -->
