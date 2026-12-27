---
id: MD-118
title: 'A 20 on a death save that saves the whole party is announced'
status: Done
assignee: []
created_date: '2026-12-27T01:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 118000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "Had a case where everyone fell but one hero threw a nat-20 back to 1 hp and was able to revive the rest of the party. Thought it was a bug until I read the log."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
A banner over the map and a shine on the hero's tile, on every device (src/table/cheer.js); the log says it in one line; the score sheet counts it and the story may mention it (g.tally.saved).

Tested: tests/table-tally.spec.mjs
<!-- SECTION:NOTES:END -->
