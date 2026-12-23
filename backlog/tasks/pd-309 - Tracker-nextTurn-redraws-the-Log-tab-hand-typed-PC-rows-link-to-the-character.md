---
id: PD-309
title: >-
  Tracker: nextTurn() redraws the Log tab; hand-typed PC rows link to the
  character
status: Review Complete
assignee: []
created_date: '2026-12-16T20:50:00Z'
updated_date: '2026-12-16T20:51:00Z'
labels:
  - v5.0
dependencies: []
ordinal: 595000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the 5.1 agent playtest run 7. (1) window.__pd.nextTurn() now re-renders the tracker so the highlight and round follow the table board's Next turn. (2) A single row typed by hand whose name matches exactly one character (case-insensitive) gets that cid and kind pc, so tracker damage reaches the sheet. (3) Stable row id for map tokens: FYI only, not done. Code: src/main.js (nextTurn hook, tracker add handler). Test: tests/play-dm.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 nextTurn() updates the Log tab highlight and round
- [ ] #2 Hand-typed row linked to its unique character; unmatched names stay plain
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Bug found in 5.1 playtest run 7, tied to the hooks card PD-307 (H4 nextTurn) and the tracker (PD-290 area).
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): play-dm.
