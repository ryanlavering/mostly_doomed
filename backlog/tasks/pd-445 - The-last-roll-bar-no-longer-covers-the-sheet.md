---
id: PD-445
title: 'The last-roll bar no longer covers the sheet'
status: Review Complete
assignee: []
created_date: '2026-12-23T07:45:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 747000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22, with a phone screenshot: "Don't hover last roll. It obscures other controls."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- The bar was pinned to the top of the sheet (PD-142.14.6). It now sits at the top of the sheet and scrolls away with it, on phones and desktop.
- A lightning roll made further down the sheet still shows its result, in the card on the mat.
- `.ch-last` in `src/app.css`. Test: `tests/characters-findings.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): characters-findings.
