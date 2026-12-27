---
id: MD-133
title: 'Second edition: the game stuck at "Left for dead"'
status: Done
assignee: []
created_date: '2026-12-27T07:50:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 133000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26 (screenshot): the last recovery checks were never finished. The bots remembered every dying state they had rolled for; the second edition's dying value goes 2, 1, 2, and the second 2 counted as rolled. Only the last one is remembered now. The panel and the party's cards also use the rules' own words and marks.

Test: tests/pf2-actions.spec.mjs (MD-133).
<!-- SECTION:DESCRIPTION:END -->
