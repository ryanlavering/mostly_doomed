---
id: MD-78
title: 'A monster whose turn passes says why'
status: Done
assignee: []
created_date: '2026-12-25T17:20:00Z'
labels:
  - playtest
dependencies: []
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Full auto playtests, seeds 66 and 67: "finds nothing to do" read like a fault, where a skeleton was turned by the cleric and a bear stood behind its own bats.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
The log says "is turned and cowers", "cannot get at anybody" or "waits" (`idleWords` in src/table/botrun.js). Test: tests/table-bots.spec.mjs "MD-78".
<!-- SECTION:NOTES:END -->
