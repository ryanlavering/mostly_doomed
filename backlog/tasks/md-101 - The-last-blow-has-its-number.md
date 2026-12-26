---
id: MD-101
title: 'The last blow has its number'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "When an enemy dies, I don't think we show the last minus badge before they turn to an X".
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A felled monster left the board in the same moment, and only tokens on the board were compared. Told from its body now (pops.js lastBlows); the token stays 0.65 s more (motion.js falls).

Tested: tests/table-pops.spec.mjs. The fallen stand 650 ms longer while the last badge shows.
<!-- SECTION:NOTES:END -->
