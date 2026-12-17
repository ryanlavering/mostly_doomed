---
id: PD-269
title: 'Game table: test plan (multi-profile e2e, real-device matrix, CI)'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 474000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Port the game_table Playwright e2e (3 isolated browser profiles: start, join with Confirm, add players via another member, shared round, reload resume, leave, host handoff, close) into the pretty_dice suite. It uses public relays today: in CI use a local test relay or tag it optional/@slow. Tests need separate browser contexts (two tabs in one profile are the same player). Manual real-device matrix before release: iPhone, iPad, Android phone, desktop without camera (paste path), Wi-Fi vs cellular. Reducer tests stay pure and @quick.
<!-- SECTION:DESCRIPTION:END -->
