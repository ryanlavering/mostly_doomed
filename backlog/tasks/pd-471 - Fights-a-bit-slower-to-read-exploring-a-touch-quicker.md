---
id: PD-471
title: 'Fights a bit slower to read, exploring a touch quicker'
status: Needs Review
assignee: []
created_date: '2026-12-23T22:00:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 773000
---

## Description

Owner, 2026-12-23 (review page, "Watching a fight": too fast): "Speed down a bit to allow easier reading of the action. Moves in free explore can speed up a tiny bit."

Every bot speed: moves, shakes and strikes take 1.35 times as long in a fight and the wait before a turn is longer (normal 0.9 s, now 1.6 s); exploring takes 0.85 of the time. Numbers: `FIGHT_K`, `EXPLORE_K`, `BREATH_START` in src/map/walk.js. Test: tests/table-house.spec.mjs.
