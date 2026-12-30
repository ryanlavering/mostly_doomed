---
id: MD-192
title: 'Hydra heads, a ghast and its ghouls, the balor''s fire'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: medium
ordinal: 192000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Three traits from the list in docs/design/monster-abilities.md.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Hydra: 25 damage in one turn costs it a head (once a turn), with the last head it dies; at the end of its turn two grow for each one lost, with 10 HP each, unless it took fire damage; it bites once per head. Balor: at the start of its turn everybody within 5 ft takes 3d6 fire, and so does whoever hits it in melee from close by. Ghast: its ghouls within 30 ft have advantage against being turned. `hardy` (`heads`, `scorch`) and `wards` (`lends`) in src/rulesets/5e/threat.js, src/table/hardy.js, src/table/wards.js; the heads are kept on the tracker row (`grit`). Left: the hydra's extra reactions, and that with one head it loses its advantage on saves. Tests: `tests/table-hardy.spec.mjs`, `tests/table-wards.spec.mjs`.
<!-- SECTION:NOTES:END -->
