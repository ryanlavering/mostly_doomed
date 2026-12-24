---
id: MD-28
title: Class features that target an ally (Bardic Inspiration and others)
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-24T23:18:00Z'
labels:
  - rules
dependencies: []
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-356.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-24: src/rulesets/5e/powers.js (what a class has), src/table/powers.js (cost, reach, g/power, g.boons), powerpane.js (the form). Bardic Inspiration, Lay on Hands, Second Wind, Rage, Action Surge, by hand and by bots. The inspiration die is rolled by itself where it can still turn a missed attack or a failed save round. Tests: tests/table-powers.spec.mjs.
<!-- SECTION:NOTES:END -->
