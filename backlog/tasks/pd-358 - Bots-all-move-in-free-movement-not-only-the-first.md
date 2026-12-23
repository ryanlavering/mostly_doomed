---
id: PD-358
title: Bots all move in free movement, not only the first
status: Review Complete
assignee: []
created_date: '2026-12-21T23:16:00Z'
updated_date: '2026-12-22T00:03:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 684000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-21: after an encounter only one player makes any moves. When every character is bot-played only the first one explores (tickFree returns early when there are no humans).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 In an all-bot party the others follow the explorer
- [ ] #2 They stop when the explorer stops (no feedback loop)
<!-- AC:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-pace.
