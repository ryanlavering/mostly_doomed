---
id: MD-77
title: 'A monster under fire that cannot get at anybody just stood there'
status: Done
assignee: []
created_date: '2026-12-25T17:20:00Z'
labels:
  - playtest
dependencies: []
ordinal: 77000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Full auto playtest, seed 63: a giant rat was shot at six rounds running and "found nothing to do". Bots only looked for a way to the nearest foe.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A monster with no way to its nearest foe takes another it can get to; behind its own kind it closes up; otherwise it leaves the line of fire, or dodges (`noWay` in src/table/bots.js). Test: tests/table-bots.spec.mjs "MD-77".
<!-- SECTION:NOTES:END -->
