---
id: MD-235
title: 'Clerics cast Spirit Guardians on the table'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 235000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The same spell as the priest's (MD-234), for heroes: a person picks it in the palette with the slot they like (1d8 more for each level above the third), a bot cleric casts it with two foes within 15 ft and learns it at level 5.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Radiant, or necrotic for an evil caster. Bots keep a slot for healing, and in a fight that is going well do not spend it on a last foe. Tests: MD-235 in tests/table-bonus-spells.spec.mjs, one of them on a phone with a real sheet.
<!-- SECTION:NOTES:END -->
