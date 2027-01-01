---
id: MD-270
title: 'A quick trip to a place more than three away'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 270000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "In order to save time transiting already traversed paths, if the party chooses to go to a spot on the map that is more than 3 rooms away they may choose to warp there. The chance of a wayward encounter along the [way] scales regularly with the number of intervening rooms, and the party might be pulled into a transit room if they find monsters."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
World map: Travel here (with what it skips and the risk) or Walk, place by place. 1 chance in 10 for each place between, house rule. Bots use it for their own long ways back. tests/travel.spec.mjs; docs/design/world.md.
<!-- SECTION:NOTES:END -->
