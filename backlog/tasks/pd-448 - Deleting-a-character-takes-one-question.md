---
id: PD-448
title: 'Deleting a character takes one question'
status: Review Complete
assignee: []
created_date: '2026-12-23T08:20:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 750000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Deleting characters is too hard now. Just a "really delete" screen and nothing is fine."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Edit > Delete asks "Really delete NAME?" with Keep and Really delete. The name is no longer typed. This replaces the owner's rule of 2026-12-12 that deleting must be hard.
- The Undo bar after a delete stays.
- `openDelete` in `src/charui.js`. Tests: `characters-ui`, `characters-findings`, `characters-select`, `undo-removals`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): characters-ui, undo-removals.
