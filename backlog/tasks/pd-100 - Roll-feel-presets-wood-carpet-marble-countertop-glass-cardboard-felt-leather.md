---
id: PD-100
title: >-
  Roll feel presets: wood, carpet, marble countertop, glass, cardboard, felt,
  leather
status: To Do
assignee: []
created_date: '2026-11-11T07:41:00Z'
updated_date: '2026-11-12T23:58:00Z'
labels:
  - feature
  - physics
  - surface
  - whenever
dependencies: []
priority: medium
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-11-10: the bounciness and friction sliders feel nice and are a solid base set; explore the space and save named presets (wood, carpet, marble countertop, glass, cardboard, felt, leather). Maybe more parameters later (damping, restitution per material, tray wall bounce). Ideas: a preset dropdown at the top of the Roll feel section, presets bundle bounce / dice friction / mat friction (+ later mat texture/colour PD-69/PD-93 and sound character PD-52), saved in the design JSON. Sliders then show 'Custom' when moved off a preset.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-11-12: PD-114 added a sound-only surface setting (state.surfaceMat, list felt/carpet/leather/cardboard/wood/plastic/stone/metal/glass with hardness values in MAT_HARD in index.html). Bind the roll-feel presets to it so the surface sound follows the preset.
<!-- SECTION:NOTES:END -->
