---
id: PD-473
title: 'House rules: XP for the living, the grapple number, stepping out of hiding'
status: Needs Review
assignee: []
created_date: '2026-12-23T22:00:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 775000
---

## Description

Owner, 2026-12-23 (review page): XP "Only the living", the number to escape a grapple "Hide it", a hidden character who steps into view "Lose it at once"; "Follow DnD rules when possible. For things outside rules, make a decision and allow house-rule modifier."

Those are the start values; each has a drop-down under Settings, Advanced table rules (`HOUSE` in src/table/allow.js). To know: whoever can be attacked can also see, so with "seen at once" hiding seldom gives advantage on an attack; the other choice keeps it until the turn ends.

The grapple number is hidden on the screen and in the log, not in the data players' devices hold. Tests: tests/table-house.spec.mjs, table-stance, table-conditions.
