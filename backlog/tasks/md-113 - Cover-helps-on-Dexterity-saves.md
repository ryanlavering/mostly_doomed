---
id: MD-113
title: 'Cover helps on Dexterity saves'
status: Done
assignee: []
created_date: '2026-12-26T20:00:00Z'
labels:
  - rules
dependencies:
  - MD-112
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
SRD: half cover gives +2 and three-quarters cover +5 on Dexterity saves, not only on AC. Found when the owner asked what cover does (MD-112).
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- `saveCover` in `src/table/stance.js`; whether cover counts on a save is the rule set's to say (`coverSave`).
- Counted from where the area starts: the caster for a cone or a line, the middle of a death burst, else the point of origin.
- Only cover on the map counts, not creatures in between. A save aimed at one creature gets none (Sacred Flame ignores cover).
- The save card says it: "pending, +2 for cover".

Test: `tests/table-cover.spec.mjs`.
