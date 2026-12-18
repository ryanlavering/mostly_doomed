---
id: PD-237
title: >-
  Re-run fairness/calibration checks for approximated dice on the 4.3 tray
  (background)
status: To Do
assignee: []
created_date: '2026-12-05T07:55:00Z'
labels:
  - v4.3
  - whenever
dependencies: []
ordinal: 443000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tray is 8% smaller, apron 1.3, camera wider (2026-12-04). Calibration should not depend on tray size, so current records stand; re-run tools/oddball/fairness.mjs and the farm (gem/gum records) in a background thread to confirm, and bump ENGINE_VERSION only if numbers move.
<!-- SECTION:DESCRIPTION:END -->
