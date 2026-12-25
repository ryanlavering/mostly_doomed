---
id: MD-74
title: 'A rolled scene with a monster the party cannot hurt'
status: Done
assignee: []
created_date: '2026-12-25T17:20:00Z'
labels:
  - playtest
dependencies: []
ordinal: 74000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Full auto playtest, seed 57: 57 rounds against a wererat, which is immune to ordinary weapons; nobody in the party had anything else.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A rolled scene leaves out monsters that fewer than half of the party can hurt with a weapon or a damaging cantrip (src/table/canhurt.js). Spells that cost a slot do not count: they run out. A DM can still place any monster by hand. Test: tests/table-populate.spec.mjs "MD-74".
<!-- SECTION:NOTES:END -->
