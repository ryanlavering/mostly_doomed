---
id: PD-273
title: >-
  Large screen: replayable rolls (seed + throw params as an op), cross-device
  determinism check
status: To Do
assignee: []
created_date: '2026-12-12T22:32:00Z'
labels:
  - v5.0
  - game-table
  - large-screen
  - v5.x
milestone: m-3
dependencies:
  - PD-263
ordinal: 476000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Enabler for both layouts. A roll becomes an op carrying seed, throw parameters, start side and tray, so every device and the large screen replay the same physics instead of streaming frames. Spike first: is the engine bit-identical across Chrome/Safari/Firefox, desktop/phone (Math.* differences, float ordering, fixed 1/60 s stepping with mulberry32 RNG)? Rule: the roller writes the result into the op (honor system) and replay is display only, so a mismatch cannot corrupt state; log or show a small notice if replay disagrees. Define ordering for overlapping rolls (op-log order at fixed ticks, or one roll at a time).
<!-- SECTION:DESCRIPTION:END -->
