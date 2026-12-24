---
id: MD-40
title: 'After a fight the bots fan out, gather at a find, and move on smoothly'
status: In Progress
assignee: []
created_date: '2026-12-24T10:30:00Z'
labels:
  - table
dependencies: []
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: fan out to search after a fight and regroup upon findings; move on after 3 rounds with nothing new or 5 moves once 900f the non-wall map is seen; the move to the next scene was clunky and jerky.

Built: src/table/sweep.js, tickSweep in botrun.js, veil.js (curtain between scenes), onward.js (the whole way out in one walk). "5 total moves" is read as five moves by the party together. Test: table-sweep.spec.mjs, table-onward.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
