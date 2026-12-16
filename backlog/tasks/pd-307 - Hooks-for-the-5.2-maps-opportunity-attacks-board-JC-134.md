---
id: PD-307
title: Hooks for the 5.2 map's opportunity attacks (board JC-134)
status: Review Complete
assignee: []
created_date: '2026-12-15T19:21:00Z'
updated_date: '2026-12-16T06:17:00Z'
labels:
  - v5.0
  - hooks
dependencies: []
ordinal: 593000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Requested by the 5.1 session, not urgent until 5.2d: H1 __pd.rollAttack(cid, attackKey) through the normal roll pipeline (required); H2 __pd.attacksOf(cid) with reach (monster pack has no reach: needs monster schema v2); H3 tracker rows carry size and speed; H4 optional turn-change event. Also export acOf (see PD-300). Do these after slice 3 so the pipeline is stable.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
5.1 board JC-139 (2026-12-15) adds hook H5: __pd.rollSave(...) so the DM can roll every monster's save against a template through the 5.0 roll code (monster saves from the pack, results pass/fail to players).

2026-12-16: H1-H5 built (src/hooks.js, window.__pd, docs/design/table-hooks.md), tests/hooks.spec.mjs
<!-- SECTION:NOTES:END -->
