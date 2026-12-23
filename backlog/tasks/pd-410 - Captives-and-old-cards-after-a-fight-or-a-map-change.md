---
id: PD-410
title: 'Captives and old cards after a fight or a map change'
status: Review Complete
assignee:
  - '@leftovers-b8300b'
created_date: '2026-12-22T06:40:00Z'
labels:
  - v5.1
dependencies: []
priority: low
ordinal: 710000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Runs 8 to 10: tapping a captive's square did nothing and gave no reason; an unconscious captive left the board at the end of the fight without a word; an answered rest offer and a closed vote followed the party to the next map.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Tapping a captive's square says why nobody can stop there and what to do
- [x] #2 Recent events says who carried an unconscious captive out
- [x] #3 An answered rest and a closed vote are gone after a map change; open ones stay
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Claimed 2026-12-21 by session 'v5.1-e2e playtest backlog cleanup' [b8300b], branch v5.1-leftovers, worktree pretty_dice-leftovers.
Decision: an open rest offer or vote goes along to the new map, because people still have to answer it.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-leftovers, table-captives.
