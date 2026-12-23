---
id: PD-347
title: >-
  Encounter flow graph and top-down UI reorganisation (model, evaluation,
  proposal)
status: Review Complete
assignee: []
created_date: '2026-12-20T05:47:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 637000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Durable action-sequence graph of an encounter (src/table/flow.js, spec), UI evaluation against it (docs/design/encounter-flow.md), proposal R1-R5. Awaiting owner direction on the proposal.
<!-- SECTION:DESCRIPTION:END -->

## Progress (2026-12-20)
- Design: docs/design/encounter-ui-design.md (Opus), wireframes docs/design/encounter-ui-mockups.html, review docs/design/encounter-flow-review-2026-12-19.md.
- R0 done (98e86c5): flow graph revision, now.js, entrySpots, tidOf.
- R1 done: Now strip (nowpane.js), tid fix (D13), W1 (report ends on next move), W2 (reactions by encounter round).
- Owner decisions: humans roll their own initiative (W8, option 1: DM 'Roll for the rest' only); mockups approved.
- Next: R2 stage card + More shell, R3 de-duplicate, R4 party split / Offer, R5 player pass, W8.

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: playtest 14 at e7094fc was the first run with no major problem; full suite green on GitHub.
<!-- SECTION:NOTES:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): replaced by the approved panel design PD-457; table-now, table-now-ui.
