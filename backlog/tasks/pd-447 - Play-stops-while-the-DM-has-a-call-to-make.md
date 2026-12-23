---
id: PD-447
title: 'Play stops while the DM has a call to make'
status: Review Complete
assignee: []
created_date: '2026-12-23T08:10:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 749000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "If there's a call for the dm to make, other actions and turns stop until that is resolved."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- A call is: an action, move or result waiting for the DM's answer; an idea to rule on, or what its check brought; a look at something to rule on, or what it showed; a death effect to deal with. Not a call: a roll a player still owes, votes, seat claims, XP.
- Does not stop play: what a bot looks over, and a death effect in a fight that only bots play, so that a solo fight can be watched (PD-452).
- Meanwhile bots and monsters wait, nobody ends a turn or moves, and buttons say why. What players ask lines up behind the first call. Fixed on the way: with one action held, the countdown used to run on and let the next one through by itself.
- The DM may still correct things by hand (HP, tokens). Reactions and death saves that were already asked for can be answered.
- Everybody reads "The DM is deciding: …. Everything else waits."; the DM reads "Play waits for your ruling".
- `dmCall()` in `src/table/allow.js`. Tests: `tests/table-dmcall.spec.mjs`, `tests/table-allow.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-dmcall, table-allow.
