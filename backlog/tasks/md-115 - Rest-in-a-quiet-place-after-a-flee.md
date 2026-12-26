---
id: MD-115
title: 'Rest in a quiet place after a flee'
status: Done
assignee: []
created_date: '2026-12-26T21:00:00Z'
labels:
  - feature
dependencies:
  - MD-53
ordinal: 115000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "If the party escapes to a quiet room they may take a rest there." "On flee."
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- They still arrive without a rest. Once they have looked about for a round with no foe in sight, and none is hidden there, a rest is offered: a long one when somebody is spent, else a short one. People may decline; bots take it.
- With something hidden there, nothing is said and they go on looking about.
- Once for each flight. Not in "Every step", where the DM offers rests.

Test: `tests/table-flight.spec.mjs`.
