---
id: PD-411
title: 'Take back an action or bonus action marked by hand'
status: Review Complete
assignee:
  - '@leftovers-b8300b'
created_date: '2026-12-22T06:40:00Z'
labels:
  - v5.1
dependencies: []
priority: low
ordinal: 711000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 019: Use bonus action only marks it as used, and a wrong tap could not be undone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The same button undoes a mark set by hand
- [x] #2 An action spent by an attack, a dash or a shield cannot be taken back
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'v5.1-e2e playtest backlog cleanup' [b8300b], branch v5.1-leftovers, worktree pretty_dice-leftovers.
Decision: the mark carries byHand in g.enc.acts; the undo works only on the same turn, since acts are cleared when the turn passes.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): review-gaps.
