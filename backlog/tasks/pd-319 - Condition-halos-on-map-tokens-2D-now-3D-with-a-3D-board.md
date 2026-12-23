---
id: PD-319
title: Condition halos on map tokens (2D now, 3D with a 3D board)
status: Review Complete
assignee: []
created_date: '2026-12-16T22:26:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 604000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner request 2026-12-16. Tokens on the v5.1 table map draw a ring of coloured arcs, one per condition: fixed colours for the 16 standard conditions (dmkit CONDITIONS), a rotating palette for custom labels in order of first appearance (case-insensitive), band markers ignored. Conditions come from the shared character card and the tracker projection (name or linked cid). A legend under the board names the colours in use, and tapping any token names its conditions in the status strip, so colour is never the only signal. Hidden monsters get no halo for players (their tracker row is hidden too). Later: redo as 3D effects when a 3D board exists (halo.js stays pure for reuse). Code: src/map/halo.js, src/map/mappane.js (condsFor, haloData, draw, legend). Tests: tests/map-halo.spec.mjs, tests/table-session.spec.mjs (conditions show as halos). Screenshot: test-results/session/halos-phone.png. Commit 0e5d9e1 on v5.1-dev.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Standard conditions have fixed distinct colours
- [ ] #2 Custom labels take rotating palette colours, case-insensitive
- [ ] #3 Legend and tap-to-name text accompany the colours
- [ ] #4 No halo or legend entry for a hidden monster on a player's screen
<!-- AC:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-halo; owner approved the 2D halos.
