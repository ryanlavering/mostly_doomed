---
id: PD-340
title: >-
  Map paint shapes: line, rectangle and circle/ellipse tools (outline or filled)
  for terrain painting
status: Review Complete
assignee: []
created_date: '2026-12-19T18:54:00Z'
labels:
  - dm-kit
  - v5.1
  - owner-feedback
dependencies: []
ordinal: 624000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner 2026-12-19. The map paint tools should include line, rectangle and circle/ellipse, not just the freehand brush (today a stroke paints the cells under the finger, src/map/mappane.js paint()/pointermove).
Scope: a shape mode that applies to whichever cell kind is selected (floor, wall, rough, water, doors, cover, reveal/hide fog): Line, Rectangle, Ellipse (circle when the box is square), each Outline or Filled. Drag from one corner/end to the other with a live preview overlay; release commits. Phone: drag works, with a tap-tap alternative (tap start, tap end) because precision matters, and a Cancel. Pure rasterisers in src/map/shapes.js (line = Bresenham, rectangle, ellipse = midpoint) with node tests; clipped to the map. One undo step per shape (add map undo/redo if there is none yet, otherwise shapes are hard to correct). Also worth adding with it: flood fill ('bucket') for filling a room.
Rules to keep: painting a wall under a token is refused (existing check), and fog shapes use the existing reveal/hide tools. Related: PD-338 (placement tools; the same drag shapes could place rows of trees or furniture), PD-327.

Done 2026-12-22: with a paint tool chosen there is a "Paint shape" list: Freehand, Line, Rectangle, Oval (outline or filled; a square box gives a circle) and Fill an area. Drag with a live preview, or tap both ends; Cancel shape drops a start. One undo step per shape; a wall never goes under a token; it works for terrain, doors, cover and fog. A secret door stays one square at a time. src/map/shapes.js, spec map-shapes.
<!-- SECTION:DESCRIPTION:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): map-shapes.
