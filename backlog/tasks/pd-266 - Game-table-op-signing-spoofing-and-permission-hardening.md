---
id: PD-266
title: 'Game table: op signing, spoofing and permission hardening'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 471000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ops forwarded by other peers are trusted once inside the table; only the transport authenticates the direct sender. Trystero identities (verified userId) could sign ops so a peer cannot forge another author's ops. Also: admit-message source check (currently only the inviter peer id named in the QR), invite expiry/one-time use, Decline handling, rate limits. Spike limitation noted in game_table README.
<!-- SECTION:DESCRIPTION:END -->
