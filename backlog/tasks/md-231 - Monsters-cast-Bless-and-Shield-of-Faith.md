---
id: MD-231
title: 'Monsters cast Bless and Shield of Faith'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: high
ordinal: 231000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Part of MD-147: acolytes and couatls bless their friends as a fight begins; cult fanatics, guardian nagas and mummy lords put a Shield of Faith on whoever has the most foes at their side.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
BLESS and FAITH in src/rulesets/5e/threat.js, favour/letGo/tickHolds in src/table/foecast.js, planning in src/table/bots.js. Concentration as for Hold Person; a Shield of Faith is given up to hold somebody. Tests: two MD-231 tests in tests/table-foecast.spec.mjs. Sanctuary left out: a save before every blow would slow fights.
<!-- SECTION:NOTES:END -->
