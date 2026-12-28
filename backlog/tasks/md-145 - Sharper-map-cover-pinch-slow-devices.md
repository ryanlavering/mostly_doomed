---
id: MD-145
title: 'The sharper map: cover in its own colours, two fingers, slow devices; larger exit marks'
status: In Progress
assignee: []
created_date: '2026-12-28T12:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 145000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "cover shows up in front but loses colors", "sometimes map ends up in the wrong place when auto-moved viewport", "exit labels are a little too small they can take up their whole map tile", "on slower devices, will the sharper map be more sluggish? Can we autodetect that".

The board has more dots than the page since MD-142, and two places still counted in the old measure. The piece of cover put back over a token was cut from another part of the board (`liftCover`); a pinch scrolled about twice too far (`zoomTo`). Tests now run the pinch and the camera on a fine screen. A slide or zoom of the view checks at its end that it is where it was going; that the view was wrong for another reason on an iPhone is not ruled out (no Safari here).

`src/map/sharp.js`: the time between frames after a drawing; below about 22 frames a second the board is drawn with fewer dots, 2, 1.5, 1, for this visit. Exit marks fill their square, their names are up to 20 px.

Tests: map-pictures, map-gestures, map-frame.
<!-- SECTION:DESCRIPTION:END -->
