---
id: PD-261
title: >-
  Game table: bring the table core into pretty_dice (vendor bundle, build
  scripts, hosted-only)
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 466000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Copy src/ (table.js, reducer.js, net.js, qr.js, ui.js) and vendor/table-vendor.js from ryanlavering/game_table into pretty_dice as a module group; decide copy vs submodule vs package. Pretty Dice has no build step, so keep the committed vendor bundle (npm run vendor in game_table rebuilds it). scripts/build-static.py inlines modules for the single-file offline/artifact builds: the artifact sandbox blocks WebRTC, WebSocket and camera, so hide the table UI there (feature-detect) and in the offline file say it needs the hosted site. Pages build must serve vendor/ . Check CSP and the import map. Rename storage keys and appId to pretty_dice-specific values.
<!-- SECTION:DESCRIPTION:END -->
