---
id: PD-414
title: Token initials from the name's words, and the full name on hover
status: Review Complete
assignee: []
created_date: '2026-12-22T06:54:00Z'
updated_date: '2026-12-22T07:34:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 714000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-21: 'When monster and player tokens are placed, the two digits should be initials for multiple names, but don't use "t" from "the" (Larry the Brave -> LB, not Lt). Monsters like "Giant Owl" should get "GO", not "Gi". Hovering over a token should give its full name as a tooltip.'
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Larry the Brave is LB, Giant Owl is GO, on the map and in the lists
- [x] #2 Hovering a token shows its full name
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done 2026-12-21: src/table/initials.js; tables saved with the old letters are worked out again, chosen letters are kept. The name shows with the square on hover. Spec: tests/map-describe.spec.mjs.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-describe.
