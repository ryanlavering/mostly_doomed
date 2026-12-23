---
id: PD-440
title: 'Random character scrolls the panel up on a phone'
status: Review Complete
assignee: []
created_date: '2026-12-23T06:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 742000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Hitting random character scrolls to top of panel on mobile."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Cause: with a map open, the "is in your bag" note was written under the board, and that note scrolls itself into view (1443 to 647 px at 390x700).
- The note now appears under the Random character button and nothing scrolls (`src/table/tablepane.js`).
- Test: `tests/table-bag-list.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-bag-list.
