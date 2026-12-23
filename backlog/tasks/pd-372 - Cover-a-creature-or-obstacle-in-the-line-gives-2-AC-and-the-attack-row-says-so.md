---
id: PD-372
title: >-
  Cover: a creature or obstacle in the line gives +2 AC, and the attack row says
  so
status: Review Complete
assignee:
  - '@cleanup-35f0f2'
created_date: '2026-12-22T05:50:00Z'
updated_date: '2026-12-22T08:09:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 698000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 10, action 008: the attack row says nothing about cover when an ally stands between attacker and target.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Half cover from a creature in the line is applied to the roll and named before Attack
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'pretty_dice backlog status' [35f0f2] (4ad60830), branch v5.1-cleanup, worktree pretty_dice-cleanup.

Built (coverOf in src/table/range.js). Decisions: the clearest open line counts; best cover, not the sum; the target's own cover square counts unless the attacker is adjacent; fallen creatures give no cover; bots do not yet move to avoid cover; the tracker's hand-set cover is not read by table attacks. The row shows +2 or +5, never the target's AC. Specs: table-cover.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-cover.
