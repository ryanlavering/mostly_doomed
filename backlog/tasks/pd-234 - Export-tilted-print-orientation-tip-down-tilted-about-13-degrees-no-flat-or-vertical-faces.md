---
id: PD-234
title: 'Export: tilted print orientation (tip down, tilted about 13 degrees so no face is flat or vertical)'
status: To Do
assignee: []
created_date: '2026-12-05T00:50:00Z'
labels:
  - feature
  - export
  - v4.3
  - whenever
dependencies: []
priority: low
ordinal: 440000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner follow-up (2026-12-04): add a third Orientation option to the STL/3MF export panel, "Tip down, tilted (no flat or vertical faces)". The owner's test project (/home/ryan/code/local/pretty-dice-d20-22mm-tip-2.3mf) tilts the tip-down d20 by about 13.1 degrees around roughly the axis (-0.38, 0.90, 0.21) so no face is exactly vertical or flat while no face or edge touches the build plate. Generalise per shape: pick the tilt that minimises the worst overhang and avoids exactly vertical or horizontal faces (small search over rotations about the tip axis plus a small tilt), then drop to z = 0. Wait for the owner's print comparison (tip vs tilted) before choosing defaults.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A tilted orientation is offered in the export panel and the 3MF/STL carry it; volume unchanged, lowest point is a single vertex at z = 0
- [ ] #2 No face normal is within 3 degrees of vertical or horizontal for d20 (d4 to d120 where possible)
- [ ] #3 Test per shape family; spec sheet notes the orientation
<!-- AC:END -->
