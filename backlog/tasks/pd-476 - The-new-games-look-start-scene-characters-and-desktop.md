---
id: PD-476
title: 'The new game''s look: start screen, scene, characters, sheet, desktop'
status: Needs Review
assignee: []
created_date: '2026-12-23T23:50:00Z'
labels:
  - v5.1
dependencies: [PD-475]
parent_task_id: PD-474
priority: high
ordinal: 476000
---

## Description

Owner, 2026-12-23, on the mock-up (https://claude.ai/artifact/EgwJs3dhCE9acehLw99rbc): "Mock up looks good. Let's make that happen." Build the Start, Roll the scene, My characters, Sheet and Desktop screens of the mock-up on play.html, on top of PD-475. The fight screen is today's, filling the page. The name is still open and stays in one constant.

## Acceptance Criteria

- [x] Start: map picture, Continue with the scene and whose turn, Just me, New table, Join a table, Characters (Dice comes with PD-477)
- [x] Each screen matches the mock-up at 390 px; nothing scrolls sideways at 320 px
- [x] Desktop: map on the left; turn, actions, party and log on the right
- [x] A way back is in view on every screen

## Implementation Notes

Owner review: look and feel only. Tests: tests/play-look.spec.mjs, tests/play-page.spec.mjs. The unreliable solo adventure test had two causes, neither from this card: PD-478 (also on the version before) and a test that read the round after a fight could be over.

Differences from the mock-up: no Dice button and no throw on the mat (PD-477); the scene screen keeps all six rows and the table controls, so the party is below the fold at 390x700; the sheet keeps today's controls below the new head; New table is a small dialog. Decided here: a reload stays in the table; a Just me game waits while the start screen shows.
