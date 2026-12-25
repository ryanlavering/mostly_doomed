---
id: MD-23
title: 'Gentler DM setup: what you really need to start'
status: Needs Review
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T14:16:00Z'
labels:
  - dm
dependencies: []
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-326.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built to docs/design/first-table.md (see its 'As built'). DM of a game with friends: card 'To start you need' (party screen of New game step 2; home screen in place of the empty map; one line over the buttons once a map is built by hand), gone for good once a scene is started; fold, put away, back by the menu entry 'What you need to start' (there is no help in the menu). Players: waiting words. Just me: no card. No new taps to start. Kept apart from 'Set the scene' (what stands on the map), never shown in the same sheet.
Tests: tests/first-table.spec.mjs (4 @quick, 3 browser; screenshots test-results/shots/md23-*). Passed with table-home, play-flow, table-now, table-boundary, table-boundaries, rule-sets (51 passed).
To look at: with a map built by hand and no character placed the card says 'You can start' while the line above says to place one; on the party screen 'Fill with random heroes' is gold beside the card's Invite.
<!-- SECTION:NOTES:END -->
