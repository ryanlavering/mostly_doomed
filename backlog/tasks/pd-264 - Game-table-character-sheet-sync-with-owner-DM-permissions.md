---
id: PD-264
title: 'Game table: character sheet sync with owner/DM permissions'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies:
  - PD-263
ordinal: 469000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Character sheets (spike/characters work) as shared objects: each sheet has an owner; owner and DM can edit, others read. HP, conditions, resources, notes as ops with last-writer-wins per field (lamport order) unless a field needs a counter/merge rule. Permissions live in the reducer so a modified client cannot cheat (it can still read everything). DM = the host role; handoff moves edit rights. Decide what a late joiner receives (whole log vs snapshot).
<!-- SECTION:DESCRIPTION:END -->
