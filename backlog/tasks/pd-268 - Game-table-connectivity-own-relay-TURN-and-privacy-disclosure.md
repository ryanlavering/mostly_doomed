---
id: PD-268
title: 'Game table: connectivity (own relay, TURN) and privacy disclosure'
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 473000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-12: public Nostr relays + public STUN work well on real devices; leave as is for now, may run our own relay later. When needed: a relay of our own (Cloudflare Worker + Durable Object suggested; Trystero accepts a custom relay list, public ones as fallback) and TURN credentials for strict NATs/cellular. Keep the in-app third-party disclosure accurate (relays see IPs and timing, STUN sees IPs, nothing sees table content). The no-relay two-way QR exchange was described, not built; only if relays prove a problem.
<!-- SECTION:DESCRIPTION:END -->
