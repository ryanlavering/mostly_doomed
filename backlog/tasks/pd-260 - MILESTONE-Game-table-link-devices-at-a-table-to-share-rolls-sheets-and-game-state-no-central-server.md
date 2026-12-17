---
id: PD-260
title: >-
  MILESTONE: Game table - link devices at a table to share rolls, sheets and
  game state (no central server)
status: To Do
assignee: []
created_date: '2026-12-12T21:34:00Z'
labels:
  - epic
  - milestone
  - v5.0
  - game-table
  - v5.x
milestone: m-3
dependencies: []
ordinal: 465000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-11/12. Several players link their own devices so Pretty Dice and character sheets share game state. No central server: anyone can join or drop at any time and the table stays consistent; DM vs player is a role anyone can hold and hand over. Spike done and owner-tested on real devices: repo ryanlavering/game_table (~/code/game_table), live https://ryanlavering.github.io/game_table/ (Trystero over public Nostr relays + STUN, one-way invite QR with a Confirm prompt, full op-log replicated on every device, host as a role). Design and decisions: docs/design/game-table-integration.md. Owner 2026-12-12: keep the transport as is; own relay maybe later.

Cards: PD-261 core into pretty_dice, PD-262 table shell UI, PD-263 shared roll log (game module), PD-264 character sheet sync, PD-265 hidden info, PD-266 op signing/hardening, PD-267 log growth/versioning, PD-268 connectivity + privacy disclosure, PD-269 test plan.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A table of 3+ real devices (iPhone, iPad, desktop) shares rolls and character sheets in Pretty Dice
- [ ] #2 Join, leave, drop, reload and rejoin all keep every device consistent
- [ ] #3 DM role can be handed over; permissions enforced
- [ ] #4 Table is hidden in artifact/offline builds that cannot do WebRTC
<!-- AC:END -->
