---
id: PD-267
title: 'Game table: log growth, snapshots and schema versioning'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 472000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The op log only grows (localStorage persistence, every join syncs it all). Add periodic snapshot/compaction ops all peers agree on, a log size budget, and a schema version in ops/state so old saved tables and mixed app versions fail gracefully. Define behavior for a device that returns after a long absence or after the host closed the table while it was offline (stale open table today).
<!-- SECTION:DESCRIPTION:END -->
