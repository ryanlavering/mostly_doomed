---
id: PD-342
title: 'End-to-end encounter spike: start to finish on a fresh phone (solo or table)'
status: In Progress
assignee: []
created_date: '2026-12-19T19:45:00Z'
updated_date: '2026-12-19T23:33:00Z'
labels:
  - v5.1
  - spike
dependencies: []
ordinal: 626000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-19 main task. Run an encounter end to end, as fast as possible from a fresh phone with no stored data. Plan, gap table and slices E0 to E5: docs/design/e2e-encounter.md. Branch spike/encounter-e2e off v5.1-dev (proposed).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-19: E0-E5 built on spike/encounter-e2e (not pushed). Full npm test: 1512 pass; failures traced to my Pass button name, auto-reveal of hand-hidden tokens, and the golden Start game label (all fixed); pips and matrix M3 are load flakes that pass alone. Gaps: several players per device, heal is a stand-in, reward/captive lite. See docs/design/e2e-encounter.md.
<!-- SECTION:NOTES:END -->
