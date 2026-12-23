---
id: PD-364
title: 'Quiet rounds: bots stop after 3 with nothing new and the DM is told to move on'
status: Review Complete
assignee: []
created_date: '2026-12-21T23:18:00Z'
updated_date: '2026-12-22T00:03:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 690000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-21: how many rounds do we run after combat, or before it with no enemies, before leaving the room? Maybe 3. Today free movement has no rounds and no limit. Count a quiet round each time every standing character has had a move with nothing new found (no new cells, loot, door, captive or monster). Anything new resets the count. The DM decides whether to leave.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 After 3 quiet rounds, before or after a fight, bots stop and the DM's strip offers: rest, next map, keep exploring
- [ ] #2 Any discovery resets the count; a person's own moves are never blocked
<!-- AC:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-quiet.
