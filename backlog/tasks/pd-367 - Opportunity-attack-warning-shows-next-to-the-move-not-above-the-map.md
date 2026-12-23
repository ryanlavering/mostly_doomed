---
id: PD-367
title: Opportunity attack warning shows next to the move, not above the map
status: Review Complete
assignee: []
created_date: '2026-12-21T23:43:00Z'
updated_date: '2026-12-22T05:26:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 693000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run 7: the warning that a move provokes sits above the map and is out of view when scrolled to the board on a phone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On a 390 px screen the warning and Disengage are visible with the previewed path
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done 2026-12-21: orange note with Disengage pinned to the board beside the previewed step; never covers the path or target square. Spec: tests/table-choose.spec.mjs.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-choose.
