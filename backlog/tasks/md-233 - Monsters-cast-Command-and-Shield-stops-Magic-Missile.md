---
id: MD-233
title: 'Monsters cast Command and Shield stops Magic Missile'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - monsters
dependencies: []
priority: high
ordinal: 233000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Part of MD-147: cult fanatics, guardian nagas, mummy lords and androsphinxes command a hero to grovel, deep gnomes blind one, and a mage, lich, sphinx or couatl with its Shield up takes nothing from Magic Missile.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
ORDER and BLIND in src/rulesets/5e/threat.js, weighed by bestSpell in src/table/castplan.js, Shield in applyHit in src/table/castrun.js. Tests: two MD-233 tests in tests/table-foecast.spec.mjs.
<!-- SECTION:NOTES:END -->
