---
id: PD-373
title: 'Short rest at the table: offer to spend Hit Dice'
status: Review Complete
assignee:
  - '@cleanup-35f0f2'
created_date: '2026-12-22T05:57:00Z'
updated_date: '2026-12-22T08:09:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 699000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 016: the DM's Short rest answers for everyone at once, logs 'nothing to restore' at 3/9 HP and never mentions Hit Dice, which can only be spent on the sheet (about 9 taps each). Bots never spend theirs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A hurt character with Hit Dice left is offered them on a short rest at the table
- [x] #2 Bots spend Hit Dice while they are badly hurt
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'pretty_dice backlog status' [35f0f2] (4ad60830), branch v5.1-cleanup, worktree pretty_dice-cleanup.

Built (restpane.js, rest.js op g/resthd, charOps.hitDice). Decisions: a person or a human-run seat taps for each die, never automatic; a bot spends one at a time until it is at half HP; the offer ends at full HP, with no dice left, on Done, or when a fight starts; the table gets one line with the total. Known gap: the offer is lost on a page reload (the sheet's own button still works). Specs: table-rest, including the real page at 390 px.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-rest.
