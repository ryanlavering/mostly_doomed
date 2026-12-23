---
id: PD-446
title: 'The bag does not scroll sideways on a phone'
status: Review Complete
assignee: []
created_date: '2026-12-23T08:00:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 748000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22, with a screenshot of the character Edit form: "This screen allows side to side scroll on mobile and should not allow horizontal"
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Cause: the help text under "Standard rules" was as wide as its row plus a 28 px indent, on the Edit form and in the creator.
- The text now fits, and the bag's Designs, Sets and Characters lists scroll up and down only.
- `src/app.css`. Test: `tests/bag-no-sideways.spec.mjs` (390 and 320 px wide).

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): bag-no-sideways.
