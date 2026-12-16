---
id: PD-316
title: 'Bug: pack text extraction errors in SRD classes (orig PD-302)'
status: Done
assignee: []
created_date: '2026-12-16T20:51:00Z'
labels:
  - v5.0
dependencies: []
ordinal: 602000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in playtest round 1 (board JC-33, approved). Barbarian Rage showed table cells, Danger Sense held Rage text, Sneak Attack swallowed Thieves' Cant, Fighter 17 lacked Indomitable. Fixed in scripts/packs/make-srd51-v2.py, pack regenerated, oracle 240 rows 0 mismatches. Test: tests/features.spec.mjs. Original card: PD-302.
<!-- SECTION:DESCRIPTION:END -->
