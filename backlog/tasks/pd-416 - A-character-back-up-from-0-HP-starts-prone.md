---
id: PD-416
title: A character back up from 0 HP starts prone
status: Review Complete
assignee: []
created_date: '2026-12-22T10:13:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 717000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest 11, action 010 (R11-2). By the rules a character who falls to 0 HP is prone, and standing up costs half their speed. The table lets them walk their full speed. Prone also gives attackers within 5 ft advantage and farther ones disadvantage (src/table/stance.js edges).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 After getting up from 0 HP in a fight, standing costs half the speed before the first move
- [x] #2 Attacks on and by a prone creature get the right advantage or disadvantage, with the reason in the line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: done in e7094fc, seen working in playtest 14 (disadvantage shown, Stand up cost 15 ft). Standing up by moving is covered by specs only.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-prone.
