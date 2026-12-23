---
id: PD-359
title: 'Table play speed: pace bot turns so people can follow'
status: Review Complete
assignee: []
created_date: '2026-12-21T23:16:00Z'
updated_date: '2026-12-22T00:03:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 685000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-21: hard to track bot turns and what is happening; add a tunable wait / play speed. A DM setting shared with the table that sets the pause before a bot turn and between its steps.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 DM can choose the speed and it is remembered with the table
- [ ] #2 Each bot step (move, attack, heal) is visible on its own at Normal and Slow
<!-- AC:END -->

Owner, 2026-12-23 (review page): the shake is right; "Too fast": a bit slower in a fight, a tiny bit quicker in free explore. Follow-up: PD-471.
