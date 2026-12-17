---
id: PD-231
title: 'Play option: tray shape (rectangle, square, hexagon, octagon, circle)'
status: To Do
assignee: []
created_date: '2026-12-04T08:30:00Z'
labels:
  - feature
  - play
  - physics
  - v4.3
  - whenever
dependencies: []
priority: medium
ordinal: 420000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Let the player pick the shape of the rolling tray in Play, from a set of shape defaults we build: rectangle (today's default), square, hexagon, octagon, circle. Today the tray is a rectangle sized to the dice (halfX, halfZ in src/main.js startRoll), with the invisible-wall layout (slab above WALLH_DEFAULT, skirt of APRON_DEFAULT, hard outer boundary; see src/engine-version.js and docs). Owner: 'I've always wondered if the tray was a rectangle or square.' Open design points: polygon/circular walls need the slab and hard boundary rebuilt per shape (today: four planes plus four boxes); tray area must scale with dice count for every shape; random drop spots, flick clamp and 'inside tray' checks use rectangle bounds; the roll camera framing and the wide-dice ease-out use rollHalf; tray shape is a physics change so it bumps ENGINE_VERSION only for non-default shapes and calibrations/goldens must stay valid for the rectangle default; persist the choice (setting, not part of a die design) and expose in grammar/URL (e.g. ?tray=hex) if cheap; the mat (felt) drawing and the dock must follow the shape; coin trays and game modes keep their own sizing.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A Play control chooses tray shape among rectangle, square, hexagon, octagon, circle; rectangle stays the default and its physics, goldens and calibration are unchanged
- [ ] #2 Every shape contains every die type (flick from the skirt, random drops, rests, rerolls) with no escapes: an escape test per shape over all shape families
- [ ] #3 Invisible-wall layout (low skirt, slab above 1.9, hard outer boundary) works for polygon and circular edges; no new lean bias at corners (measure lean rate and chi2 for d6, d20, d2 on hexagon and circle)
- [ ] #4 Camera framing and the wide-dice ease-out fit every shape on phone and desktop viewports
- [ ] #5 Choice persists, is a Play setting (not saved in a die design), and per-shape tests plus goldens pass
<!-- AC:END -->
